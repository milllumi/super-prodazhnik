/* Native assigned-salon monthly outlook. Separate from the weighted KPI OSS forecast. */
(function(root){
  'use strict';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const finite=Number.isFinite, collator=new Intl.Collator('ru',{numeric:true});
  const months=['январь','февраль','март','апрель','май','июнь','июль','август','сентябрь','октябрь','ноябрь','декабрь'];
  const day=d=>/^(\d{2})\.(\d{2})\.(\d{4})$/.exec(String(d||''));
  function monthOf(label){
    const m=/^([а-яё]+)\s+(\d{4})$/iu.exec(String(label||'').trim());
    const month=m?months.indexOf(m[1].toLocaleLowerCase('ru-RU'))+1:0;
    return month?m[2]+'-'+String(month).padStart(2,'0'):'';
  }
  const number1=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1});
  const names={below:'Ниже плана',ok:'Закрывает план',none:'Нет оценки'};
  const order={below:0,none:1,ok:2};
  const metricNames=['Прогноз к плану','Не хватит к концу месяца','Текущий темп / день','Нужно / день'];
  function model(data,A,fcBase,lastCheck){
    if(data?.role!=='manager'||typeof fcBase!=='function')return {shops:[],rows:[],full:0,left:null};
    const shops=Array.isArray(data.salons)?data.salons:[], full=A.today>0?A.today-1:A.passed;
    const period=monthOf(data.month), checked=day(lastCheck?.d);
    const inPeriod=d=>d&&d[3]+'-'+d[2]===period&&Number(d[1])>=1&&Number(d[1])<=A.dim;
    const monthReady=Boolean(period&&A.dim>0&&(!checked||inPeriod(checked)));
    const left=monthReady?Math.max(0,A.today>0?A.dim-A.today+1:A.dim-Math.max(0,A.passed||0)):null;
    const rows=shops.flatMap((s,shop)=>(Array.isArray(s.dirs)?s.dirs:[]).map(x=>{
      const history=Array.isArray(x.days)?x.days:[];
      // The service sends fact=0 for not-yet-loaded salons. Require an actual numeric daily record.
      const observed=history.filter(y=>finite(y.v)).map(y=>day(y.d));
      const datesMatch=observed.every(inPeriod);
      const haveFact=observed.some(inPeriod);
      const haveCompleted=full>0&&observed.some(d=>inPeriod(d)&&Number(d[1])<=full);
      const fact=datesMatch&&haveFact&&finite(x.fact)?x.fact:null;
      const hasPlan=finite(x.plan)&&x.plan>0;
      const official=hasPlan&&x.planSrc==='месяц';
      const source=official?'Лист «План»':hasPlan&&x.planSrc==='на дату'?'Только план на дату':'Месячный план не подтверждён';
      const fb=monthReady&&haveCompleted&&fact!==null ? fcBase(history,fact,A.dim,A.today,A.passed) : null;
      const forecast=finite(fb?.forecast)?fb.forecast:null, pace=finite(fb?.pace)?fb.pace:null;
      const pct=official&&forecast!==null?forecast/x.plan*100:null;
      const gap=pct===null?null:Math.max(0,x.plan-forecast);
      const need=official&&monthReady&&fact!==null&&left>0?Math.max(0,x.plan-fact)/left:null;
      const state=pct===null?'none':pct<100?'below':'ok';
      const detail=!official?source:(!monthReady||!datesMatch)?'Период данных не подтверждён':!haveFact?'Факт ещё не загружен':!haveCompleted?'Нет завершённых дней с фактом':'';
      return {shop,salon:String(s.name||'').trim(),label:String(x.label||x.key||''),unit:x.unit==='шт'?'шт':'₽',
        state,detail,source,fact,plan:official?x.plan:null,forecast,pct,gap,pace,need};
    }));
    for(const s of Array.isArray(data.unmatched)?data.unmatched:[]){
      const salon=String(s||'').trim();
      if(salon&&!shops.some(x=>x.name===salon))rows.push({shop:-1,salon,label:'Нет данных по салону',unit:'',
        state:'none',detail:'Салон не сопоставлен с выгрузкой',source:'—',fact:null,plan:null,forecast:null,pct:null,gap:null,pace:null,need:null});
    }
    rows.sort((a,b)=>order[a.state]-order[b.state]||(a.pct??Infinity)-(b.pct??Infinity)||collator.compare(a.salon,b.salon)||collator.compare(a.label,b.label));
    return {shops,rows,full:monthReady?Math.max(0,full||0):0,left};
  }
  function amount(n,u,precise=false){
    if(!finite(n))return '—';
    if(n>0&&n<(precise?0.05:0.5))return 'меньше '+(precise?'0,1 ':'1 ')+u;
    return number1.format(precise?n:Math.round(n))+' '+u;
  }
  const pct=n=>!finite(n)?'—':n<100&&n>=99.95?'меньше 100%':n>0&&n<0.05?'меньше 0,1%':number1.format(n)+'%';
  function mount(host,data,A,{fcBase,lastCheck,selected='all',state}={}){
    if(!host||data?.role!=='manager')return null;
    const m=model(data,A,fcBase,lastCheck);
    const allowed=v=>v==='all'||/^\d+$/.test(v)&&Boolean(m.shops[Number(v)]);
    const wanted=state?.shop??selected;
    const filters={shop:allowed(wanted)?wanted:'all',state:Object.hasOwn(names,state?.state)?state.state:'all'};
    const opts=(entries,chosen)=>entries.map(([value,label])=>`<option value="${esc(value)}"${value===chosen?' selected':''}>${esc(label)}</option>`).join('');
    const shops=m.shops.map((s,i)=>[String(i),s.name]);
    const date=lastCheck?.d?'Последний чек в выгрузке: '+lastCheck.d+(lastCheck.t?' · '+lastCheck.t:''):'Дата последнего чека недоступна';
    const basis=m.full>0?'Темп по завершённым дням до '+m.full+'-го числа включительно':'Нет закрытых дней для расчёта';
    host.innerHTML=`<section class="card an-risk" aria-labelledby="anRiskTitle">
      <header class="ar-head"><div><h2 id="anRiskTitle" tabindex="-1">Риски месяца</h2><p>${esc([data.month,basis].filter(Boolean).join(' · '))}</p></div><div class="ar-date"><span>${esc(date)}</span>${m.left===0?'<b>Месяц завершён</b>':m.left!==null?`<b>Осталось ${m.left} дн.</b>`:''}</div></header>
      <dl class="ar-totals" aria-label="Итого по выбранному салону"></dl>
      <div class="ar-tools">
        ${shops.length>1?`<label><span>Салон</span><select data-ar-shop aria-label="Салон">${opts([['all','Все доступные салоны'],...shops],filters.shop)}</select></label>`:''}
        <label><span>Статус</span><select data-ar-state aria-label="Статус">${opts([['all','Все строки'],...Object.entries(names)],filters.state)}</select></label>
        <span class="ar-result" role="status" aria-live="polite"></span>
      </div>
      <div class="ar-data"></div>
      <p class="ar-note">Прогноз показывает, чем закончится месяц при текущем темпе, а не гарантирует результат. Недобор — разница между планом месяца и прогнозом, а не остаток до плана на сегодня. План на дату не подменяет план месяца.</p>
    </section>`;
    const card=host.querySelector('.an-risk'), target=card.querySelector('.ar-data');
    const riskCell=(text,i)=>`<td role="cell"><span class="ar-mobile-label" aria-hidden="true">${metricNames[i]}</span><b>${text}</b></td>`;
    function draw(){
      const scoped=filters.shop==='all'?m.rows:m.rows.filter(r=>r.shop===Number(filters.shop));
      const shown=filters.state==='all'?scoped:scoped.filter(r=>r.state===filters.state);
      const count=Object.keys(names).map(k=>[k,scoped.filter(r=>r.state===k).length]);
      card.querySelector('.ar-result').textContent=shown.length+' из '+scoped.length+' строк';
      card.querySelector('.ar-totals').innerHTML=count.map(([k,n])=>`<div data-state="${k}"><dt>${names[k]}</dt><dd>${n}</dd></div>`).join('');
      const empty=scoped.length?'Нет строк с таким статусом.':'Нет данных по доступным салонам.';
      const table=`<table data-xl="skip" role="table" aria-label="Риски по салонам"><thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">Салон / направление</th>${metricNames.map(n=>`<th scope="col" role="columnheader">${n}</th>`).join('')}</tr></thead><tbody role="rowgroup">${shown.map(r=>`<tr data-state="${r.state}" role="row"><th scope="row" role="rowheader"><b>${esc(r.salon)}</b><span>${esc(r.label)}</span><small class="ar-label" data-state="${r.state}">${esc(r.detail||names[r.state])}</small></th>${[pct(r.pct),amount(r.gap,r.unit),amount(r.pace,r.unit,true),amount(r.need,r.unit,true)].map(riskCell).join('')}</tr>`).join('')}</tbody></table>`;
      target.innerHTML=shown.length?table:`<p class="ar-empty" role="status">${empty}</p>`;
      card.monthRiskSheets=shown.length?[{name:'Риски месяца',rows:[
        ['Салон','Направление','Статус','Единица','Источник плана','Факт','Прогноз на месяц','План месяца','К плану, %','Недобор до плана','Темп в день','Нужно в день','Причина недоступности'],
        ...shown.map(r=>[r.salon,r.label,names[r.state],r.unit,r.source,r.fact??'',r.forecast??'',r.plan??'',r.pct??'',r.gap??'',r.pace??'',r.need??'',r.detail])
      ]}]:[];
      // The existing decorator offers Excel for real tables only; keep it in sync after a filter.
      if(typeof root.decorate==='function')root.decorate(host);
    }
    for(const [key,selector] of [['shop','[data-ar-shop]'],['state','[data-ar-state]']]){
      const select=card.querySelector(selector);if(!select)continue;
      select.addEventListener('change',()=>{
        filters[key]=select.value;
        for(const x of select.options)x.toggleAttribute('selected',x.value===filters[key]);
        select.value=filters[key];draw();
      });
    }
    draw();return filters;
  }
  const api=Object.freeze({model,mount});
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.AnalyticsMonthRisk=api;
})(globalThis);
