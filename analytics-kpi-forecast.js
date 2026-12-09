/* Weighted forecast: facts, targets and cutoff come from the same authorized KPI period. */
(function(root){
  'use strict';
  const columns=[['phones','Телефоны','₽'],['acc','Аксессуары','₽'],['serv','Услуги','₽'],['ins','Страховки','₽'],['sim','SIM','шт']];
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const finite=Number.isFinite, nf=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:0});
  const percentFormat=new Intl.NumberFormat('ru-RU',{minimumFractionDigits:1,maximumFractionDigits:1});
  const formatPercent=x=>!finite(x)?'—':x<100&&x>=99.95?'<100%':percentFormat.format(x)+'%';
  const dates=x=>/^\d{2}\.\d{2}\.\d{4}$/.test(String(x??''))?String(x):'';
  const format=(x,unit)=>finite(x)?nf.format(x)+(unit==='%'?'%':' '+unit):'—';
  function metrics(plan,fact,fraction){
    const validFrac=finite(fraction)&&fraction>0&&fraction<=1+1e-8;
    const validFact=finite(fact), validPlan=finite(plan)&&plan>0;
    const projected=validFrac&&validFact&&validPlan?fact/fraction:null;
    return {fact:validFact?fact:null,plan:validPlan?plan:null,
      ratio:projected==null?null:fact/(plan*fraction)*100,projected};
  }
  const descriptions={
    kpi_period_missing:'Не удалось определить месяц текущего KPI ОСС.',
    source_period_mismatch:'Дата факта или «Целей» не относится к месяцу текущего KPI ОСС.',
    invalid_source_date:'Не удалось прочитать дату факта или период «Целей».',
    sales_period_missing:'Продажи за выбранный в KPI ОСС месяц ещё не загружены.',
    fraction_missing:'На дату отчёта в «Целях» нет накопленной доли плана.',
    fraction_zero:'На дату отчёта накопленная доля плана равна нулю: прогноз пока не рассчитывается.',
    source_missing:'Не найдены «Цели» или «Факт продаж».',
    source_unavailable:'Не удалось загрузить параметры прогноза из источников.'
  };
  function render(model,selected){
    if(!model || !Array.isArray(model.shops))return '';
    const period=/^\d{4}-(0[1-9]|1[0-2])$/.test(String(model.period??''))?model.period:'';
    const month=period?new Date(period+'-01T00:00:00Z').toLocaleString('ru-RU',{timeZone:'UTC',month:'long',year:'numeric'}):'';
    const reportDate=dates(model.asOf);
    const entries=model.shops.filter(s=>s&&typeof s.name==='string');
    const index=entries.findIndex(s=>s.name===selected);
    const shop=entries[index], warning=descriptions[model.issue]||'';
    const eligible=finite(model.fraction)&&model.fraction>0&&model.fraction<=1+1e-8;
    const note=warning||(!eligible?'Нет накопленной доли плана за месяц KPI ОСС.':'План на месяц × накопленная доля на дату отчёта.');
    const table=shop?'<div class="tbl an-kpi-scroll" tabindex="0" role="region" aria-label="Прогноз по направлениям"><table class="an-kpi-table"><thead><tr><th scope="col">Направление</th><th scope="col">Факт</th><th scope="col">План месяца</th><th scope="col">Прогноз</th><th scope="col">К плану месяца</th></tr></thead><tbody>'+columns.map(([key,title,unit])=>{
      const v=metrics(shop.plans?.[key],shop.facts?.[key],model.fraction);
      return '<tr><th scope="row">'+title+'</th><td>'+format(v.fact,unit)+'</td><td>'+format(v.plan,unit)+'</td><td>'+format(v.projected,unit)+'</td><td><strong class="an-kpi-result" data-state="'+(v.ratio==null?'none':v.ratio>=100?'ready':'below')+'">'+esc(formatPercent(v.ratio))+'</strong></td></tr>';
    }).join('')+'</tbody></table></div>':('<p class="an4-muted">'+(entries.length?'Выберите салон из доступных.':'Нет данных по доступным салонам за месяц KPI ОСС.')+'</p>');
    return '<section class="card an4-surface an-kpi-card" aria-label="Прогноз по KPI ОСС"><header class="an4-cardhead"><div><h2>Прогноз по KPI ОСС</h2><p class="an4-muted">'+esc([month,reportDate?'по '+reportDate:''].filter(Boolean).join(' · '))+'</p></div>'+
      (entries.length?'<label class="an4-filter"><span>Салон</span><select data-an-kpi-shop aria-label="Салон в прогнозе по KPI ОСС"><option value=""'+(index<0?' selected':'')+'>Выберите салон</option>'+entries.map((s,i)=>'<option value="'+esc(s.name)+'"'+(i===index?' selected':'')+'>'+esc(s.name)+'</option>').join('')+'</select></label>':'')+
      '</header><p class="an4-muted an-kpi-note" role="status">'+esc(note)+'</p>'+table+'</section>';
  }
  const out=Object.freeze({render,metrics});
  if(typeof module!=='undefined'&&module.exports)module.exports=out;
  else root.AnalyticsKpiForecast=out;
})(globalThis);
