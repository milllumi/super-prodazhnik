/* TM/authorized DL report only. Read existing payroll results; never recalculate payouts. */
(function(root){
  'use strict';
  const columns = [
    {key:'bonusNow',label:'Факт бонуса'}, {key:'bonusFc',label:'Прогноз бонуса'},
    {key:'protectNow',label:'Факт защиты'}, {key:'protectFc',label:'Прогноз защиты'}
  ];
  const periods = {protectNow:'protectedBonusNow',protectFc:'protectedBonusFc'};
  const labels = {yes:'На защите',no:'Без защиты',unknown:'Не определено'};
  const priority = {yes:0,no:1,unknown:2};
  const collator = new Intl.Collator('ru',{numeric:true});
  const amount = new Intl.NumberFormat('ru-RU',{maximumFractionDigits:0});
  const percent = new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1});
  const num = v => typeof v==='number' && Number.isFinite(v) ? v : null;
  const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  function totalWithProtection(before,topUp,result){
    if(before===null||topUp===null)return null;
    return num(result)??num(before+topUp);
  }
  function share(topUp,total){return topUp!==null&&total!==null&&total>0 ? num(topUp/total*100) : null;}
  function normalize(row){
    const status = num(row.rate)===null || !(num(row.workH)>0) || num(row.perH)===null ? 'unknown' :
      row.prot===true ? 'yes' : row.prot===false ? 'no' : 'unknown';
    const bonusNow=num(row.total), bonusFc=num(row.fc);
    const protectNow=status==='unknown'?null:num(row.protNow);
    const protectFc=status==='unknown'||bonusFc===null||!(num(row.planH)>0)?null:num(row.protFc);
    return {
      name:String(row.name||'').trim() || 'Без имени',
      role:String(row.role||'').trim(),
      salon:String(row.ttFull||row.tt||'').trim() || 'Без салона',
      status, bonusNow, bonusFc, protectNow, protectFc,
      protectedBonusNow:totalWithProtection(bonusNow,protectNow,row.totalProt),
      protectedBonusFc:totalWithProtection(bonusFc,protectFc,row.fcProt)
    };
  }
  function summarize(people){
    const knownSums={}, coverage={}, counts={yes:0,no:0,unknown:0};
    for(const k of [...columns.map(x=>x.key),...Object.values(periods)]){
      const known=people.filter(p=>p[k]!==null);
      coverage[k]=known.length;
      knownSums[k]=known.length ? known.reduce((a,p)=>a+p[k],0) : null;
    }
    for(const person of people)counts[person.status]++;
    return {knownSums,coverage,counts,n:people.length};
  }
  function model(raw){
    const people=raw.map(normalize), salonMap=new Map();
    for(const person of people){
      const team=salonMap.get(person.salon)||[];
      team.push(person);salonMap.set(person.salon,team);
    }
    const groups=Array.from(salonMap,([salon,team])=>({salon,people:team.slice().sort((a,b)=>priority[a.status]-priority[b.status]||collator.compare(a.name,b.name)),...summarize(team)}));
    groups.sort((a,b)=>(b.knownSums.protectFc??-Infinity)-(a.knownSums.protectFc??-Infinity)||collator.compare(a.salon,b.salon));
    return {groups,...summarize(people)};
  }
  const money = n => amount.format(Math.round(n))+' ₽';
  const coverageText = (m,k) => 'по '+m.coverage[k]+' из '+m.n;
  const covered = (m,k) => {
    const n=m.knownSums[k];
    return n===null?'<span aria-label="Нет данных">—</span>':`<b>${money(n)}</b>${m.coverage[k]!==m.n?`<small class="bpg-coverage">${coverageText(m,k)}</small>`:''}`;
  };
  function counts({counts:c}){
    return `<span class="bpg-count"><span>${c.yes} на защите</span><span>${c.no} без защиты</span>${c.unknown?`<span>${c.unknown} не определено</span>`:''}</span>`;
  }
  function shareText(n){
    return n>0&&n<0.05?'<0,1%':n<0&&n>-0.05?'>−0,1%':percent.format(n)+'%';
  }
  // A share outside 0–100 is still printed exactly, but is not a two-piece composition.
  function shareBar(ratio){
    if(ratio===null||ratio<0||ratio>100)return '';
    return `<span class="bpg-split" aria-hidden="true"><i class="bpg-split-earned" style="width:${100-ratio}%"></i><i class="bpg-split-topup" style="width:${ratio}%"></i></span>`;
  }
  function portion(data,key,n){
    const totalKey=periods[key];
    if(!totalKey||n===null)return '';
    // A subtotal cannot use a denominator from fewer employees than its numerator.
    if(data.coverage&&data.coverage[key]!==data.coverage[totalKey])return '';
    const total=(data.knownSums||data)[totalKey];
    if(total===null)return '';
    const ratio=share(n,total);
    return `<small class="bpg-portion">${ratio===null
      ?`Итого <b>${money(total)}</b> <span aria-label="Доля не определяется">· доля —</span>`
      :`<b>${esc(shareText(ratio))}</b> от итога <b>${money(total)}</b>`}</small>${shareBar(ratio)}`;
  }
  function cells(data){
    const summary=!!data.coverage;
    return columns.map(({key,label})=>{
      const n=summary?data.knownSums[key]:data[key];
      const display=summary?covered(data,key):n===null?'<span aria-label="Нет данных">—</span>':money(n);
      return `<td role="cell" class="bpg-money${n===null?' bpg-unknown':''}" data-bpg-field="${key}"><span class="bpg-caption" aria-hidden="true">${label}</span><span>${display}${portion(data,key,n)}</span></td>`;
    }).join('');
  }
  function render(rows){
    const m=model(rows);
    const kpi = (k,label) => `<div><b>${m.knownSums[k]===null?'—':money(m.knownSums[k])}</b><span>${label}${m.coverage[k]!==m.n?' · по '+m.coverage[k]+' из '+m.n:''}</span></div>`;
    return `<section class="card fade dl-prot" aria-labelledby="bpg-title"><h2 id="bpg-title">Защита бонуса по салонам</h2>
      <div class="hero-row num dl-hero">${kpi('protectFc','Прогноз защиты на месяц')}${kpi('protectNow','Доплата на сегодня')}<div><b>${m.counts.yes} из ${m.n}</b><span>Сотрудников на защите</span></div></div>
      <p class="bpg-note" id="bpg-note">Итоговый бонус = заработанный бонус + доплата по защите. Процент показывает долю доплаты в итоговом бонусе, не в зарплате. Факт — на сегодня, прогноз — на плановые часы месяца. Показаны сотрудники, включённые в расчёт бонуса. «—» означает, что данных не хватает.</p>
      <div class="bpg-tools">
        <div class="bpg-legend" aria-label="Состав полосы бонуса">
          <span><i class="bpg-split-earned" aria-hidden="true"></i>Заработанный бонус</span>
          <span><i class="bpg-split-topup" aria-hidden="true"></i>Доплата по защите</span>
        </div>
        <div class="bpg-filterbar"><label for="bpg-status-filter">Статус сотрудника</label>
          <select id="bpg-status-filter" aria-describedby="bpg-filter-hint"><option value="all">Все</option><option value="yes">На защите</option><option value="no">Без защиты</option><option value="unknown">Не определено</option></select>
          <span class="bpg-result" role="status" aria-live="polite">${m.n} из ${m.n}</span>
          <span class="bpg-filter-hint" id="bpg-filter-hint">Только строки сотрудников; итоги и Excel не меняются.</span>
        </div>
      </div>
      <div class="bpg-layout"><table class="bpg-table" role="table" aria-labelledby="bpg-title" aria-describedby="bpg-note">
      <colgroup><col class="bpg-col-name"><col class="bpg-col-state"><col span="4"></colgroup>
      <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">Салон / сотрудник</th><th scope="col" role="columnheader">Статус</th>${columns.map(c=>`<th scope="col" role="columnheader">${c.label}</th>`).join('')}</tr></thead>
      ${m.groups.map((group,i)=>{
        const id='bpg-people-'+i;
        return `<tbody class="bpg-salon" role="rowgroup"><tr class="bpg-group" role="row"><th scope="row" role="rowheader"><button type="button" class="bpg-toggle" aria-expanded="${i===0}" aria-controls="${id}" data-bpg-toggle><i aria-hidden="true"></i><span>${esc(group.salon)}</span></button><span class="bpg-legacy">Прогноз с защитой: ${covered(group,'protectedBonusFc')}</span></th><td class="bpg-state" role="cell">${counts(group)}<small class="bpg-coverage bpg-group-filter" hidden></small></td>${cells(group)}</tr></tbody>
        <tbody class="bpg-people" id="${id}" role="rowgroup"${i===0?'':' hidden'}>${group.people.map(p=>`<tr class="bpg-person" role="row" data-bpg-status="${p.status}"><th scope="row" role="rowheader">${esc(p.name)}${p.role?`<small>${esc(p.role)}</small>`:''}</th><td class="bpg-state" role="cell"><span class="bpg-status" data-status="${p.status}">${labels[p.status]}</span></td>${cells(p)}</tr>`).join('')}
        <tr class="bpg-filter-empty" role="row" hidden><td colspan="6" role="cell">В этом салоне нет сотрудников с выбранным статусом.</td></tr></tbody>`;
      }).join('')}
      <tfoot role="rowgroup"><tr class="bpg-group bpg-total" role="row"><th scope="row" role="rowheader">Итого</th><td class="bpg-state" role="cell">${counts(m)}</td>${cells(m)}</tr>
      <tr class="bpg-combined" role="row"><td colspan="6" role="cell">Бонус с защитой по всем салонам, прогноз: ${covered(m,'protectedBonusFc')}</td></tr></tfoot></table></div></section>`;
  }
  function bind(card,rows){
    if(!card)return;
    const m=model(rows);
    const groups=Array.from(card.querySelectorAll('[data-bpg-toggle]'),btn=>{
      const people=card.querySelector('#'+btn.getAttribute('aria-controls'));
      return people?{btn,people,rows:Array.from(people.querySelectorAll('.bpg-person')),
        empty:people.querySelector('.bpg-filter-empty'), tally:btn.closest('tr').querySelector('.bpg-group-filter')}:null;
    }).filter(Boolean);
    const setOpen=(g,on)=>{g.people.hidden=!on;g.btn.setAttribute('aria-expanded',String(on));};
    for(const g of groups)g.btn.addEventListener('click',()=>setOpen(g,g.people.hidden));
    const filter=card.querySelector('#bpg-status-filter'), result=card.querySelector('.bpg-result');
    let normalOpen=null;
    filter?.addEventListener('change',()=>{
      const value=filter.value, active=value!=='all';
      // Card capture clones the current DOM, including the selected status caption.
      for(const option of filter.options)option.toggleAttribute('selected',option.value===value);
      filter.value=value;
      if(active&&!normalOpen)normalOpen=groups.map(g=>!g.people.hidden);
      let matched=0;
      groups.forEach((g,i)=>{
        let count=0;
        for(const row of g.rows){
          const visible=!active||row.dataset.bpgStatus===value;
          row.hidden=!visible;
          if(visible)count++;
        }
        g.empty.hidden=!active||count!==0;
        g.tally.hidden=!active;
        g.tally.textContent='По фильтру: '+count;
        if(active)setOpen(g,count>0);
        else if(normalOpen)setOpen(g,normalOpen[i]);
        matched+=count;
      });
      if(!active)normalOpen=null;
      result.textContent=matched+' из '+m.n;
    });
    const xl = n=>n===null?'—':Math.round(n);
    const cells = obj=>columns.map(c=>xl(obj[c.key]));
    const keys=['protectNow','protectFc','protectedBonusFc','bonusNow','bonusFc'];
    const header=['Салон','На защите','Сейчас, ₽','Прогноз, ₽','Бонус с защитой, прогноз, ₽','Факт бонуса, ₽','Прогноз бонуса, ₽','Без защиты','Не определено','Учтено: факт защиты','Учтено: прогноз защиты','Учтено: прогноз бонуса с защитой','Учтено: факт бонуса','Учтено: прогноз бонуса'];
    const summary = (label,x)=>[label,x.counts.yes+' из '+x.n,...keys.map(k=>xl(x.knownSums[k])),x.counts.no,x.counts.unknown,...keys.map(k=>coverageText(x,k).slice(3))];
    const sheets = [{name:'Защита бонуса по салонам',rows:[header,...m.groups.map(x=>summary(x.salon,x)),summary('Итого',m)]},
      {name:'Сотрудники',rows:[['Салон','Сотрудник','Статус',...columns.map(c=>c.label+', ₽'),'Итоговый бонус, факт, ₽','Итоговый бонус, прогноз, ₽','Доля защиты в бонусе, факт, %','Доля защиты в бонусе, прогноз, %'],...m.groups.flatMap(x=>x.people.map(p=>[
        p.salon,p.name,labels[p.status],...cells(p),xl(p.protectedBonusNow),xl(p.protectedBonusFc),
        share(p.protectNow,p.protectedBonusNow)??'—',share(p.protectFc,p.protectedBonusFc)??'—'
      ]))]}];
    Object.defineProperty(card,'bonusProtectionSheets',{value:sheets});
  }
  root.BonusProtection=Object.freeze({render,bind});
})(globalThis);
