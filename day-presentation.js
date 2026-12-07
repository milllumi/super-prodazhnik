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
    const dates=[...new Set(sal.flatMap(s=>(s.dirs||[]).flatMap(x=>(x.days||[]).filter(z=>z.v&&stamp.test(String(z.d))).map(z=>z.d))))];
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
      const rawDay=(x.days||[]).find(z=>z.d===date);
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
    total.rating=grade(missing?null:total.fact,total.plan);
    total.gap=missing||total.fact===null||total.plan===null||total.plan<=0?null:total.fact-total.plan;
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
  return {grade,showPct,chip,options,build,spark,render,keys,labels,esc};
});
