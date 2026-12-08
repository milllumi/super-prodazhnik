(function (root) { "use strict";
const h=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const stateNames={pending:'Без комментария',review:'На проверке',closed:'Без нарушения',violation:'Нарушение',legacy:'Подтверждён ранее'};
const sc={pending:'p',review:'r',closed:'c',violation:'v',legacy:'l'};
const reasonNames=root.ReceiptReasons.groups, reasonGroup=root.ReceiptReasons.normalize, reasonLabel=root.ReceiptReasons.label;
const promoNames={known:'Акция подтверждена',none:'Без акции',unknown:'Нет данных об акции'};
const types={smart:'Смартфоны',key:'Кнопочные',mixed:'Смешанные',unknown:'Тип не определён'};
const weekStart=iso=>{const d=new Date(iso+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10)};
const fmt=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short',timeZone:'UTC'});
const fmtMonth=new Intl.DateTimeFormat('ru-RU',{month:'long',year:'numeric',timeZone:'UTC'});
const weekLabel=k=>fmt.format(new Date(k+'T00:00:00Z')).replaceAll('.','');
const monthLabel=k=>fmtMonth.format(new Date(k+'-01T00:00:00Z'));
const VIEW="<header class=\"rdash-heading\">\n  <p class=\"rdash-kicker\">Аналитика чеков</p>\n  <h1>Контроль допродаж</h1>\n  <p class=\"rdash-context\"><span id=\"rdDeviceContext\">Смартфоны · допродажи</span> <span class=\"rdash-context-separator\" aria-hidden=\"true\">·</span> <span id=\"scope\" class=\"rdash-scope\"></span></p>\n</header>\n<div class=\"rd-device-select\" id=\"rdDeviceSelect\" role=\"group\" aria-label=\"Тип телефона\"><button class=\"chipb\" type=\"button\" data-device=\"smart\" aria-pressed=\"true\">Смартфоны</button><button class=\"chipb\" type=\"button\" data-device=\"key\" aria-pressed=\"false\">Кнопочные телефоны</button></div>\n<section class=\"card filters\" aria-label=\"Основные фильтры\">\n<label>Период<select id=\"period\"></select></label>\n<label id=\"groupBox\">РТТ / УТТ<select id=\"group\"></select></label><label>Салон<select id=\"salon\"></select></label>\n<label>Неделя<select id=\"week\"></select></label><button id=\"reset\">Сбросить</button>\n</section>\n<div id=\"rdPhonePromo\" hidden></div><div id=\"rdSmartReport\">\n<section class=\"kpis\" id=\"kpis\" aria-label=\"Ключевые показатели\"></section>\n<div class=\"major\"><section class=\"card panel\"><div class=\"panelhead\"><h2>Доля без допов по неделям</h2><span class=\"tag\">Доля, %</span></div><p class=\"sub\">Сравнение типов телефонов. Нажмите на точку, чтобы выбрать неделю.</p><div class=\"legend\" id=\"trendLegend\"></div><div id=\"trend\"></div></section>\n<section class=\"card panel\"><div class=\"panelhead\"><h2 id=\"salonTitle\">Сравнение салонов</h2><span class=\"tag\" id=\"salonCount\"></span></div><p class=\"sub\">Сортировка по доле без допов. Справа количество / все чеки с телефоном.</p><div class=\"legend\"><span><i class=\"dot p\"></i>Без комментария</span><span><i class=\"dot r\"></i>На проверке</span><span><i class=\"dot c\"></i>Без нарушения</span><span><i class=\"dot v\"></i>Нарушение</span><span><i class=\"dot l\"></i>Старое решение без классификации</span></div><div id=\"salons\"></div></section></div>\n<div class=\"minor\"><section class=\"card panel\"><h2>Почему без допов</h2><p class=\"sub\">Причины со слов сотрудника, не решение ТМ.</p><div id=\"reasons\" class=\"bars\"></div></section>\n<section class=\"card panel\"><h2>Акции в чеках</h2><p class=\"sub\">По данным кассы, не по совпадению с периодом акции.</p><div id=\"promos\" class=\"bars\"></div></section>\n<section class=\"card panel\"><h2>Повторные нарушения</h2><p class=\"sub\">От двух разных чеков, подтверждённых ТМ.</p><div id=\"people\"></div></section></div>\n<section class=\"card panel drill\" id=\"drill\"><div class=\"panelhead\"><div><h2>Расшифровка до чека</h2><p class=\"sub\">Нажмите на показатель, точку графика или салон.</p></div><button id=\"clearDrill\">Снять выбор</button></div><p class=\"filtercontext\" id=\"context\" role=\"status\"></p><div class=\"btns\" id=\"states\"></div><details class=\"rfilters\"><summary>Фильтры чеков</summary><div><label>Сотрудник<select id=\"employee\"></select></label><label>Причина<select id=\"reason\"></select></label><label>Акция<select id=\"promo\"></select></label><label>Поиск по чеку или модели<input id=\"search\" type=\"search\" placeholder=\"Номер или модель\"></label></div></details><div id=\"receipts\"></div></section>\n<details class=\"method\"><summary>Как считаются показатели и работает доступ</summary><p>Доля без допов = число чеков, где проданы только смартфоны / все чеки со смартфонами этого типа. Чек считается один раз. Чеки со смешанными или неопределёнными типами не включаются в оценку этих двух режимов.</p><p>Нулевой объём = «Нет продаж», не 0%. Если источник не загрузился, показываем «Нет данных», а не ноль. Салоны с выполненной привязкой остаются в списке.</p><p>Сервер сначала ограничивает перечень салонов по действующим привязкам. Фильтры и расшифровка никогда не расширяют доступ. Жалоба или отсутствие комментария сами по себе не считаются нарушением. Итог фиксирует ТМ.</p></details>\n\n</div>";
function mount(host,result,open){
 host.innerHTML=VIEW;
 const $=id=>host.querySelector('#'+id), salons=result.salons, role=result.role==='ТМ'?'tm':result.role;
 const groups=new Map();
 salons.forEach(s=>(s.managers||[]).forEach(m=>groups.set(m.id,m.role+' '+m.n)));
 const months=new Map();
 const end=new Date(result.latest+'T00:00:00Z'), first=new Date(result.first+'T00:00:00Z');
 for(let i=0;i<3;i++){
  const m=new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth()-i,1)), key=m.toISOString().slice(0,7);
  if(m<first)break;
  const to=new Date(Date.UTC(m.getUTCFullYear(),m.getUTCMonth()+1,0));
  const weeks=new Set();
  for(let day=new Date(m);day<=to&&day<=end;day.setUTCDate(day.getUTCDate()+1))weeks.add(weekStart(day.toISOString().slice(0,10)));
  months.set(key,Array.from(weeks));
 }
 const data=result.counts.map(c=>({s:c.s,d:c.d,t:c.t,n:c.n,promoAudit:c.promoAudit,w:weekStart(c.d)})).concat(result.checks.map(row=>({row,s:row.sKey,d:row.iso,t:row.type,state:row.status,reason:reasonGroup(row.reason),promo:row.promo||'unknown',e:row.employeeKey,employeeName:row.employeeName,w:weekStart(row.iso)})));

let sel={}, drillStatus='', pointDetail='', limit=12, device='smart';
const pill=(c,t)=>'<span class="tag '+c+'">'+t+'</span>';
const pct=(x,y)=>y?(Math.round(x/y*1000)/10).toLocaleString('ru-RU')+'%':'—';
const sum=arr=>{const r={n:0,empty:0,pending:0,review:0,closed:0,violation:0,legacy:0}; arr.forEach(c=>{if(c.state){r.empty++;r[c.state]++}else r.n+=c.n});return r};
const assigned=()=>salons;
const currentScope=()=>salons.filter(s=>role!=='tm'||!$('group').value||(s.managers||[]).some(m=>m.id===$('group').value));
const currentWeeks=()=> $('week').value?[$('week').value]:months.get($('period').value)||[];
const currentTypes=()=>[device];
const salonName=id=>salons.find(x=>x.id===id)?.n||'';
function options(id,values,keep=true){const t=$(id),prev=keep?t.value:'';t.replaceChildren(...values.map(([k,n])=>new Option(n,k)));if(keep&&values.some(([k])=>k===prev))t.value=prev;}
function sync(reset=false){
 options('period',[...months.keys()].map(k=>[k, monthLabel(k)]),!reset);
 options('week',[['','Все недели'],...(months.get($('period').value)||[]).map(k=>[k,weekLabel(k)])],!reset);
 options('group',[['','Все РТТ / УТТ'],...Array.from(groups).map(([k,v])=>[k,v])],!reset);$('groupBox').classList.toggle('hidden',role!=='tm');
 options('salon',[['','Все закреплённые'],...currentScope().map(s=>[s.id,s.n])],!reset);
}
function base(filterSalon=true,filterType=true){
 const s=new Set(currentScope().filter(x=>!filterSalon||!$('salon').value||x.id===$('salon').value).map(x=>x.id));
 return data.filter(c=>s.has(c.s)&&c.d.startsWith($('period').value)&&(!$('week').value||c.w===$('week').value)&&(!filterType||currentTypes().includes(c.t)));
}
function clearDrillFilters(){for(const key of ['employee','reason','promo','search'])$(key).value='';}
function selectDrill(next,{jump=true,status='',detail=''}={}){
 clearDrillFilters();sel=next;limit=12;drillStatus=status;pointDetail=detail;render();
 if(jump){$('drill').scrollIntoView({block:'start'});$('clearDrill').focus({preventScroll:true});}
}
function trend(arr){
 const ws=currentWeeks(),ts=currentTypes(), coordinates=ws.map((w,i)=>ws.length===1?50:9+i*82/(ws.length-1));
 const points=ts.map(t=>ws.map(w=>sum(arr.filter(c=>c.w===w&&c.t===t))));
 const max=Math.min(100,Math.max(20, Math.ceil(Math.max(0,...points.flat().map(p=>p.n?p.empty/p.n*100:0))/20)*20));
 const y=p=>94-88*(p.empty/p.n*100)/max;
 const any=points.some(line=>line.some(p=>p.n));
 $('trendLegend').innerHTML=ts.map(t=>'<span><i class="dot '+t+'"></i>'+types[t]+'</span>').join('');
 if(!any){$('trend').innerHTML='<p class="sub">Нет продаж телефонов в выбранной выборке.</p>';return;}
 const grid=[0,max/2,max].map((p,i)=>{const a=94-i*44;return '<path d="M0 '+a+' H100" stroke="#dee6f1" stroke-width="1" vector-effect="non-scaling-stroke"/>'}).join('');
 const lines=points.map((line,i)=>{
  let seen=false,d='';
  line.forEach((p,j)=>{if(!p.n){seen=false;return;}d+=(seen?' L':' M')+coordinates[j]+' '+y(p);seen=true});
  return '<path d="'+d+'" stroke="'+(({smart:'#245ad2',key:'#6e5395',mixed:'#8c561e',unknown:'#278471'})[ts[i]])+'" stroke-width="2.4" vector-effect="non-scaling-stroke" fill="none"/>';
 }).join('');
 const groups=new Map();
 points.forEach((line,i)=>line.forEach((p,j)=>{
   if(!p.n)return;
   const yy=y(p),key=j+'-'+yy.toFixed(5),v={t:ts[i],w:ws[j],x:coordinates[j],y:yy,p};
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(v);
 }));
 const list=[...groups.values()];
 const pointText=v=>weekLabel(v.w)+' · '+types[v.t]+' · '+v.p.empty+' из '+v.p.n+' ('+pct(v.p.empty,v.p.n)+')';
 const btns=list.map((items,id)=>{
   const v=items[0], multi=items.length>1;
   const title=multi?weekLabel(v.w)+' · На точке несколько типов телефонов':pointText(v);
   const pin=items.some(v=>sel.w===v.w&&sel.t===v.t);
   return '<button type="button" class="point '+(multi?'shared-point':v.t)+'" style="left:'+v.x+'%;top:'+v.y+'%" data-point="'+id+'" data-w="'+v.w+'" '+(multi?'aria-expanded="false" aria-controls="rd-point-choices"':'data-t="'+v.t+'"')+' aria-pressed="'+pin+'" title="'+h(title)+'" aria-label="'+h(title)+'"><i aria-hidden="true">'+(multi?items.length:'')+'</i></button>';
 }).join('');
 $('trend').innerHTML='<div class="line"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">'+grid+lines+'</svg>'+[0,max/2,max].map((p,i)=>'<span class="axis" style="top:calc('+(94-i*44)+'% - 8px)">'+p+'%</span>').join('')+btns+'</div><div class="weekaxis">'+ws.map((w,i)=>'<span style="left:'+coordinates[i]+'%">'+weekLabel(w)+'</span>').join('')+'</div><p class="rd-caption" id="trace"></p><div id="rd-point-choices" class="rd-point-choices" hidden></div>';
 const choices=$('rd-point-choices');
 function setTrace(txt){const a=$('trace');if(a)a.textContent=txt||'Наведите на точку или нажмите, чтобы увидеть количество чеков.'}
 setTrace(pointDetail);
 const buttons=[...$('trend').querySelectorAll('[data-point]')];
 let opener=null;
 function closeChoice(restore=false){
  if(opener)opener.setAttribute('aria-expanded','false');
  choices.hidden=true;choices.replaceChildren();
  if(restore)opener?.focus({preventScroll:true});
  opener=null;
 }
 function pin(v){
   selectDrill({w:v.w,t:v.t},{jump:false,detail:pointText(v)});
   $('trend').querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
 }
 buttons.forEach(b=>{
   b.onmouseenter=b.onfocus=()=>setTrace(b.title);
   b.onmouseleave=b.onblur=()=>setTrace(pointDetail);
   b.onkeydown=e=>{if(e.key==='Escape'&&b===opener){e.preventDefault();closeChoice(true);}};
   b.onclick=()=>{
     const items=list[Number(b.dataset.point)];
     if(items.length===1){pin(items[0]);return;}
     if(opener===b){closeChoice(true);return;}
     closeChoice();opener=b;b.setAttribute('aria-expanded','true');
     choices.hidden=false;
     const caption=document.createElement('span');caption.textContent='Выберите тип телефона · '+weekLabel(items[0].w);
     choices.append(caption);
     items.forEach(v=>{
       const item=document.createElement('button');item.type='button';
       item.dataset.t=v.t;item.textContent=types[v.t]+' · '+v.p.empty+' из '+v.p.n;
       item.onclick=()=>pin(v);choices.append(item);
     });
     choices.querySelector('button').focus({preventScroll:true});
     if(choices.getBoundingClientRect().bottom>innerHeight)choices.scrollIntoView({block:'nearest'});
   };
 });
 choices.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();closeChoice(true);}};

}
function bars(id,rows,max,tag,colors={}){
 $(id).innerHTML=rows.length?rows.map(([k,n,v])=>'<button data-k="'+k+'" '+(sel[tag]===k?'aria-pressed="true"':'')+'><span><b>'+n+'</b><small>'+v+'</small></span><i class="rail" aria-hidden="true"><em class="'+(colors[k]||'muted')+'" style="width:'+100*v/max+'%"></em></i></button>').join(''):'<p class="sub">Нет чеков без допов в этой выборке.</p>';
}
function promoNumbers(arr){
 // Count only explicitly classified cash-register records. A blank is unknown,
 // never a missed promotion. Never infer eligibility from the handset or price.
 const total={n:0,applied:0,missed:0,excluded:0,unknown:0};
 arr.forEach(c=>{
   if(c.state||!Number.isSafeInteger(c.n)||c.n<0)return;
   total.n+=c.n;
   const source=result.promoSource===true?c.promoAudit:null;
   const valid=source&&['applied','missed','excluded'].every(k=>Number.isSafeInteger(source[k])&&source[k]>=0)
    &&source.applied+source.missed+source.excluded<=c.n;
   if(!valid){total.unknown+=c.n;return;}
   for(const k of ['applied','missed','excluded'])total[k]+=source[k];
   total.unknown+=c.n-source.applied-source.missed-source.excluded;
 });
 return total;
}
function renderPhonePromo(arr,allowed){
 const num=promoNumbers(arr), denominator=num.applied+num.missed, panel=$('rdPhonePromo');
 const byShop=base(false);
 const shops=allowed.filter(s=>!$('salon').value||s.id===$('salon').value).map(s=>[s,promoNumbers(byShop.filter(c=>c.s===s.id))]).sort((a,b)=>b[1].missed-a[1].missed||b[1].n-a[1].n);
 const metrics=[
  ['Применение акции',pct(num.applied,denominator),denominator?'Из чеков, где акция подтверждённо подходила':'Нет подтверждённых данных'],
  ['Акция применена',denominator?num.applied:'—','Подтверждено кассой'],
  ['Акция не применена',denominator?num.missed:'—','Только если акция подходила'],
  ['Нет данных об акции',num.unknown,num.n+' чеков с кнопочным телефоном в выборке']
 ];
 function tabRows(data){
  return data.map(([name,p])=>'<tr><th scope="row">'+h(name)+'</th><td>'+p.n+'</td><td>'+((p.applied+p.missed)?p.applied:'—')+'</td><td>'+((p.applied+p.missed)?p.missed:'—')+'</td><td>'+p.unknown+'</td></tr>').join('');
 }
 const table=(title,rows)=>'<section class="card panel rd-promo-panel"><h2>'+title+'</h2><div class="rd-promo-table" tabindex="0" role="region" aria-label="'+title+'"><table><thead><tr><th scope="col">Группа</th><th scope="col">Всего</th><th scope="col">Применена</th><th scope="col">Не применена</th><th scope="col">Нет данных</th></tr></thead><tbody>'+tabRows(rows)+'</tbody></table></div></section>';
 const uncovered=promoNumbers(base(true,false).filter(c=>c.t==='unknown'||c.t==='mixed')).n;
 panel.innerHTML='<div class="kpis">'+metrics.map(([n,v,d])=>'<div class="kpi"><span>'+n+'</span><b>'+v+'</b><small>'+d+'</small></div>').join('')+'</div>'
   +(!result.promoSource?'<p class="rd-promo-note" role="status">В текущей выгрузке нет признака применения акции. Эти чеки не считаются нарушениями.</p>':'<p class="rd-promo-note">Доля считается только по чекам, где акция подходила и её результат известен. Чеки без подходящей акции: '+num.excluded+'.</p>')
   +'<div class="rd-promo-grid">'+table('Акции по салонам',shops.map(([s,p])=>[s.n,p]))+table('Акции по неделям',currentWeeks().map(w=>[weekLabel(w),promoNumbers(arr.filter(c=>c.w===w))]))+'</div>'
   +(uncovered?'<p class="rd-caption">Чеков со смешанным или неопределённым типом телефона, не включённых в эту оценку: '+uncovered+'.</p>':'');
}
function render(){
 const arr=base(),a=sum(arr),allowed=currentScope(),current=allowed.filter(s=>!$('salon').value||s.id===$('salon').value), subset=arr.filter(c=>c.state), unverified=subset.filter(c=>c.promo==='unknown').length;
 $('scope').textContent=(role==='tm'?'Территория ТМ':result.role)+' · '+current.length+' из '+assigned().length+' закреплённых';
 $('rdDeviceContext').textContent=device==='key'?'Кнопочные телефоны · применение акций':'Смартфоны · допродажи';
 $('rdPhonePromo').hidden=device!=='key';$('rdSmartReport').hidden=device!=='smart';
 for(const b of $('rdDeviceSelect').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.device===device));
 if(device==='key'){renderPhonePromo(arr,allowed);return;}

 $('kpis').innerHTML=[
 ['rate','Доля без допов',pct(a.empty,a.n),a.empty+' из '+a.n+' чеков со смартфонами',''],
 ['pending','Без комментария',a.pending,'Требуется ответ сотрудника','warn'],
 ['review','На проверке',a.review,'Комментарий уже отправлен',''],
 ['violation','Подтверждено ТМ',a.violation,'Не равно числу чеков без допов','bad']
 ].map(([k,n,v,s,c])=>'<button class="kpi '+c+'" data-m="'+k+'"><span>'+n+'</span><b>'+v+'</b><small>'+s+'</small></button>').join('');
 trend(arr);
 $('salonCount').textContent=allowed.length+' в доступе';
 const salonBase=base(false);
 const sa=allowed.map(s=>({s,m:sum(salonBase.filter(c=>c.s===s.id))})).sort((a,b)=>(b.m.n?b.m.empty/b.m.n:-1)-(a.m.n?a.m.empty/a.m.n:-1)||b.m.n-a.m.n);
 $('salons').innerHTML=sa.map(({s,m})=>'<button class="salon" data-s="'+h(s.id)+'" aria-pressed="'+($('salon').value===s.id)+'"><span><b class="name">'+h(s.n)+' <small>'+h((s.managers||[]).map(m=>m.role+' '+m.n).join(' · '))+'</small></b><small>'+(m.n?'<b>'+pct(m.empty,m.n)+'</b> · '+m.empty+' / '+m.n:'Нет продаж')+'</small></span><i class="rail" aria-hidden="true">'+(m.n?Object.keys(sc).map(k=>'<em class="'+sc[k]+'" style="width:'+(100*m[k]/m.n)+'%"></em>').join(''):'')+'</i></button>').join('');
 const tallies=(field,names)=>Object.entries(names).map(([k,n])=>[k,n,subset.filter(c=>c[field]===k).length]).sort((a,b)=>b[2]-a[2]);
 bars('reasons',tallies('reason',reasonNames).filter(r=>r[2]||Object.hasOwn(root.ReceiptReasons.choices,r[0])),Math.max(1,a.empty),'reason');
 bars('promos',a.empty?tallies('promo',promoNames):[],a.empty,'promo',{known:'known',none:'none',unknown:'noinfo'});
 $('promos').insertAdjacentHTML('beforeend','<p class="rd-caption">'+(!result.promoSource?'В текущей выгрузке нет признака применённой акции.':'Покрытие кассовыми данными: '+pct(a.empty-unverified,a.empty))+'</p>');
 const people=new Map();
 subset.filter(c=>c.state==='violation'&&c.e).forEach(c=>{const k=c.e+'-'+c.s;people.set(k,{...c,count:1+(people.get(k)?.count||0)})});
 const repeats=[...people.values()].filter(c=>c.count>=2).sort((a,b)=>b.count-a.count);
 $('people').innerHTML=repeats.map(c=>'<div class="person"><button data-person="'+h(c.e)+'" data-salon="'+h(c.s)+'">'+h(c.employeeName)+'<br><small class="sub">'+h(salonName(c.s))+'</small></button><span class="flag">'+c.count+' · повтор</span></div>').join('')||'<p class="sub">Нет повторов в этой выборке.</p>';
 renderDrill(subset);
}

function renderDrill(subset){
 const {w,t,s,reason,promo,e}=sel;
 const title=[s?salonName(s):'',w===undefined?'':weekLabel(w),t?types[t]:'',reason?reasonNames[reason]:'',promo?promoNames[promo]:'',e?subset.find(c=>c.e===e)?.employeeName:'',drillStatus?stateNames[drillStatus]:''].filter(Boolean).join(' · ');
 const available=new Map(subset.filter(c=>c.e).map(c=>[c.e,c.employeeName]));
 options('employee',[['','Все сотрудники'],...available]);
 options('reason',[['','Все причины'],...Object.entries(reasonNames).filter(([k])=>k!=='legacy'||subset.some(c=>c.reason==='legacy'))]);
 root.ReceiptReasons.attach($('reason'));
 options('promo',[['','Все варианты'],...Object.entries(promoNames)]);
 const employee=$('employee').value, pickedReason=$('reason').value, pickedPromo=$('promo').value, q=$('search').value.toLocaleLowerCase('ru').trim();
 const found=subset.filter(c=>(w===undefined||c.w===w)&&(!t||c.t===t)&&(!s||c.s===s)&&(!reason||c.reason===reason)&&(!promo||c.promo===promo)&&(!e||c.e===e)&&(!drillStatus||c.state===drillStatus)&&(!employee||c.e===employee)&&(!pickedReason||c.reason===pickedReason)&&(!pickedPromo||c.promo===pickedPromo)&&(!q||[c.row.c,c.row.ph.n].some(v=>String(v||'').toLocaleLowerCase('ru').includes(q))));
 $('context').textContent=(title||'Все чеки без допов в выборке')+' · '+found.length;
 $('states').innerHTML=[['','Все статусы'],...Object.entries(stateNames)].map(([k,n])=>'<button type="button" data-state="'+k+'" aria-pressed="'+(drillStatus===k)+'">'+n+'</button>').join('');
 found.sort((a,b)=>b.d.localeCompare(a.d)||b.row.h-a.row.h||b.row.mi-a.row.mi||String(b.row.c).localeCompare(String(a.row.c)));
 $('receipts').innerHTML=found.slice(0,limit).map(c=>'<div class="receipt"><div><h3>№ '+h(c.row.c)+' · '+h(c.row.ph.n)+'</h3><span class="sub">'+h(salonName(c.s))+' · '+h(c.row.d)+' · '+h(c.employeeName||c.row.e||'Сотрудник не определён')+'<br>'+h(reasonLabel(c.row.reason))+' · '+h(promoNames[c.promo])+' '+pill(c.state,stateNames[c.state])+'</span></div><button type="button" data-key="'+h(c.row.id)+'">Открыть чек</button></div>').join('')||'<p class="sub">Нет чеков по выбранным условиям.</p>';
 if(found.length>limit)$('receipts').insertAdjacentHTML('beforeend','<div class="listfoot"><button type="button" data-more>Показать ещё</button><span class="sub">Показано '+limit+' из '+found.length+'</span></div>');
}

function drillOnly(){renderDrill(base().filter(c=>c.state));}
for(const id of ['period','week','group','salon'])$(id).onchange=()=>{
 if(id==='group'||id==='period')sync();
 sel={};drillStatus='';pointDetail='';limit=12;
 for(const k of ['employee','reason','promo','search'])$(k).value='';
 render();
};
for(const id of ['employee','reason','promo','search'])$(id).addEventListener(id==='search'?'input':'change',()=>{limit=12;drillOnly()});
$('reset').onclick=()=>{sel={};drillStatus='';pointDetail='';limit=12;sync(true);
 for(const id of ['employee','reason','promo','search'])$(id).value='';
 render();};
$('salons').onclick=e=>{const b=e.target.closest('button');if(!b)return;$('salon').value=$('salon').value===b.dataset.s?'':b.dataset.s;selectDrill({},{jump:false});[...$('salons').querySelectorAll('button')].find(x=>x.dataset.s===b.dataset.s)?.focus();};
$('kpis').onclick=e=>{const b=e.target.closest('button');if(b)selectDrill({},{status:b.dataset.m==='rate'?'':b.dataset.m});};
$('reasons').onclick=e=>{const b=e.target.closest('button');if(b)selectDrill({reason:b.dataset.k});};
$('promos').onclick=e=>{const b=e.target.closest('button');if(b)selectDrill({promo:b.dataset.k});};
$('people').onclick=e=>{const b=e.target.closest('button');if(b)selectDrill({e:b.dataset.person,s:b.dataset.salon},{status:'violation'});};
$('states').onclick=e=>{const b=e.target.closest('button');if(b){limit=12;drillStatus=b.dataset.state;drillOnly();$('states').querySelector('[aria-pressed=true]').focus();}};
$('clearDrill').onclick=()=>{ for(const k of ['employee','reason','promo','search'])$(k).value='';selectDrill({},{jump:false}); };
$('receipts').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.hasAttribute('data-more')){limit+=12;drillOnly();$('receipts').querySelector('button[data-more]')?.focus();return;}
 const c=base().find(c=>c.state&&c.row.id===b.dataset.key);if(!c)return;
 open(c.row,b,comment=>{
   c.row.comment=comment;c.row.reason=comment?.reason||'';c.reason=reasonGroup(c.row.reason);
   c.state=c.row.status=!comment?'pending':!comment.ok?'review':comment.decision||'legacy';
   render();
 });
};
$('rdDeviceSelect').onclick=e=>{
 const b=e.target.closest('button');
 if(!b||b.dataset.device===device)return;
 device=b.dataset.device;selectDrill({},{jump:false});
};
sync();render();
}
root.ReceiptDashboard=Object.freeze({mount});
})(globalThis);
