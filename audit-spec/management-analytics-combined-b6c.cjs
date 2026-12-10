'use strict';
const paceClient=require('./management-analytics-client-b6c.cjs'),secondary=require('./management-analytics-secondary-b6c.cjs');
// Isolated composition and per-section export contract. No transport, serving grants or mixed source denominators.
function compose(d,s,q){
 try{
 const exact=(o,ks)=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===ks.length&&ks.every(k=>Object.prototype.hasOwnProperty.call(o,k));
 const rights=['canPace','canRisk','canPlan','canStaff','canSim'],date=x=>typeof x==='string'&&/^(0[1-9]|[12][0-9]|3[01])\.12\.2026$/.test(x);
 if(!exact(s,['period','role','shops','cutoffs','staff',...rights])||!rights.every(k=>typeof s[k]==='boolean')||s.canPace!==true||!exact(s.cutoffs,['pace','staff','sim'])||!date(s.cutoffs.pace)||!exact(d,['pace','staff','sim'])||!exact(q,['selection','metric','week','riskState']))return null;
 const common={period:s.period,role:s.role,shops:s.shops},p=paceClient.presentation(d.pace,{...common,asOf:s.cutoffs.pace,...Object.fromEntries(rights.map(k=>[k,s[k]]))},q);if(!p)return null;
 const section=(id,allowed,reader,scope)=>{
  const cutoff=s.cutoffs[id],v=d[id];
  if(!allowed){if(cutoff!==null||v!==null)throw Error('denied');return {state:'denied',asOf:null,data:null};}
  if(cutoff===null){if(v!==null)throw Error('unbound date');return {state:'unavailable',asOf:null,data:null};}
  if(!date(cutoff)||v===null)throw Error('invalid source');
  const data=reader(v,{...common,asOf:cutoff,...scope},{selection:q.selection});if(!data)throw Error('invalid section');
  return {state:'observed',asOf:cutoff,data};
 };
 if(!Array.isArray(s.staff)||(!s.canStaff||s.cutoffs.staff===null)&&s.staff.length!==0)return null;
 const staff=section('staff',s.canStaff,secondary.readStaff,{canStaff:true,staff:s.staff}),sim=section('sim',s.canSim,secondary.readSim,{canSim:true});
 const {staff:unusedStaff,sim:unusedSim,risk,...pace}=p;
 return {format:'management-analytics-presentation-audit-v1',period:s.period,role:s.role,selection:q.selection,filters:p.filters,metric:q.metric,auditOnly:true,sourceComplete:false,servingReady:false,productionReady:false,payrollConfirmed:false,sections:{pace:{state:'observed',asOf:s.cutoffs.pace,data:pace},risk:{state:s.canRisk?'unconfirmed':'denied',asOf:s.canRisk?s.cutoffs.pace:null,data:risk},staff,sim}};
 }catch(_){return null;}
}
function model(d,s,q,section,kind,rights,interaction=null){
 try{
 const kinds=['chart','card','text','xlsx'],keys=['daily','weekly','risk','staff','staffSalons','tariffs','tariffSalons','simKpi','barakat'];
 if(!rights||Object.getPrototypeOf(rights)!==Object.prototype||Object.keys(rights).length!==4||!kinds.every(k=>Object.prototype.hasOwnProperty.call(rights,k)&&typeof rights[k]==='boolean')||!kinds.includes(kind)||!rights[kind]||!keys.includes(section))return null;
 const v=compose(d,s,q);if(!v)return null;
 const source=['daily','weekly'].includes(section)?'pace':section==='risk'?'risk':['staff','staffSalons'].includes(section)?'staff':'sim',b=v.sections[source];if(!b.data)return null;
 const x=b.data,context=['Аудит данных · наблюдения не являются подтверждённым фактом','Период: '+v.period+' · Источник раздела: '+b.asOf,'Область: '+(q.selection===null?'Все доступные салоны':v.filters.find(sh=>sh.code===q.selection).name)];
 const t=(title,headers,rows)=>({title,headers,rows}),unit=x.unit==='rub'?'₽':'шт.',dirs=['phones','acc','serv','sim','ins'],labels=['Телефоны (₽)','Аксессуары (₽)','Услуги (₽)','SIM (шт.)','Страховки (₽)'],kpi=['highBundlePlusPlus','premium'],label=g=>g.state==='mapped'?g.label:g.state==='conflict'?'Неоднозначное сопоставление':'Без сопоставления';
 const issue={source_incomplete:'Источник неполный',missing_observations:'Нет части наблюдений',source_disagreement:'Расхождение источников',unpaired_source:'Нет пары источников',plan_unconfirmed:'План не подтверждён',zero_plan:'Нулевой план',weight_missing:'Нет веса',weight_zero:'Нулевой вес'};
 let table,m=null,chart=null,selected=null;
 if(section==='daily'){
  context.push('Направление: '+x.label+' · '+unit,x.comparisonNotice,'Покрытие: '+x.pace.known+' / '+x.pace.expected);
  table=t('Динамика наблюдений',['Дата','Наблюдения ('+unit+')','Известно','Ожидалось',...(s.canPlan?['Линейный накопительный ориентир ('+unit+')']:[]),'Статус'],x.pace.daily.map(r=>[r.date,r.observed,r.known,r.expected,...(s.canPlan?[r.calendarReference]:[]),!r.historical?'Будущая дата':r.known===0?'Нет наблюдений':'Факт не подтверждён']));
  m=x.chart;selected=m.defaultIndex;chart=t('Наблюдения за день',['Дата','Наблюдения ('+unit+')'],m.labels.map((a,i)=>[a,m.series[0].values[i]]));
 }else if(section==='weekly'){
  context.push('Направление: '+x.label+' · '+unit,'Выбранная неделя: '+(x.pace.selectedWeek+1),x.comparisonNotice);
  if(s.canPlan)context.push('Линейный ориентир на дату: '+(x.pace.linearReference??'—'),'Взвешенный ориентир на дату: '+(x.pace.weightedReference??'—'));
  table=t('По неделям',['Неделя','Наблюдения ('+unit+')','Накоплено ('+unit+')','Известно','Ожидалось','Накоплено известных','Накоплено ожидаемых',...(s.canPlan?['Ориентир недели','Ориентир на конец','Ориентир на дату']:[]),'Статус'],x.pace.weeks.map(r=>[r.start+'–'+r.end,r.observed,r.observedCumulative,r.known,r.expected,r.cumulativeKnown,r.cumulativeExpected,...(s.canPlan?[r.periodReference,r.endReference,r.elapsedReference]:[]),r.started?'Факт не подтверждён':'Будущая неделя']));
 }else if(section==='risk'){
  context.push(x.notice,'Фильтр: '+({all:'Все',none:'Не подтверждено',below:'Ниже плана',ok:'Выполнено'})[q.riskState],'Не подтверждено: '+x.counts.none);
  table=t('Диагностика рисков',['Салон','Направление','Единица','Наблюдения','Известно','Ожидалось',...(s.canPlan?['План месяца']:[]),'Причины','Статус'],x.rows.map(r=>[r.shop.name,r.label,r.unit==='rub'?'₽':'шт.',r.observedSubtotal,r.known,r.expected,...(s.canPlan?[r.monthly]:[]),r.issues.map(i=>issue[i]).join('; '),'Не подтверждено']));
 }else if(section==='staff'){
  context.push(x.notice,'Доли и оценка эффективности не подтверждены');
  table=t('Сотрудники · место чека',['Сотрудник','Салон',...labels],x.rows.map(r=>[r.name,v.filters.find(sh=>sh.code===r.shop).name,...dirs.map(k=>r.observed[k])]));
 }else if(section==='staffSalons'){
  context.push(x.notice,'Нераспределённые наблюдения показаны отдельно');
  table=t('Вклад по салонам',['Салон','Тип наблюдений',...labels],x.salons.flatMap(r=>[[r.shop.name,'Всего',...dirs.map(k=>r.observed[k])],[r.shop.name,'Без сопоставления сотрудника',...dirs.map(k=>r.unattributed[k])]]));
 }else if(section==='tariffs'){
  context.push(x.notice,'Салонный итог: '+(x.observedSubtotal??'—'),'Дневной итог: '+(x.dailySubtotal??'—'),'Строки: исключение 0 — '+x.population.eligible+'; 1 — '+x.population.excluded+'; пусто — '+x.population.blank+'; конфликт — '+x.population.conflict);
  table=t('Тарифные группы',['Группа','Салонный итог (шт.)','Дневной итог (шт.)',...Array.from({length:+b.asOf.slice(0,2)},(_,i)=>String(i+1).padStart(2,'0')+'.12.2026')],x.groups.map(g=>[label(g),g.observed,g.dailySubtotal,...g.daily]));
 }else if(section==='tariffSalons'){
  context.push(x.notice,'Только строки с исключением 0');
  table=t('Тарифы по салонам',['Салон','Группа','Наблюдения (шт.)'],x.rows.flatMap(r=>r.cells.map((c,i)=>[r.shop.name,label(x.groups[i]),c.observed])));
 }else if(section==='simKpi'){
  context.push(x.kpi.notice,'Наблюдаемый знаменатель SIM: '+(x.kpi.denominator??'—'));
  table=t('KPI SIM',['Область','High Bundle ++ (шт.)','Premium (шт.)','Наблюдаемый знаменатель (шт.)'],[['Итого',...kpi.map(k=>x.kpi.overall[k].observed),x.kpi.denominator],...x.kpi.bySalon.map(r=>[r.shop.name,...kpi.map(k=>r.kpi[k].observed),r.observedSubtotal])]);
 }else{
  context.push(x.barakat.notice,'Наблюдаемый итог: '+(x.barakat.observed??'—'));
  const dates=x.barakat.daily.map((_,i)=>String(i+1).padStart(2,'0')+'.12.2026');
  table=t('Баракат по салонам',['Салон','Наблюдения (шт.)',...dates],x.barakat.rows.map(r=>[r.shop.name,r.observed,...r.daily]));
  m={labels:dates,series:[{id:'estimate',label:'Баракат · все исключения',style:'dashed',values:x.barakat.daily.slice()}],unit:'шт.',defaultIndex:dates.length-1,asOf:b.asOf,kind:'audit',subject:'Баракат'};selected=m.defaultIndex;chart=t('Баракат по дням',['Дата','Наблюдения (шт.)'],dates.map((d,i)=>[d,x.barakat.daily[i]]));
 }
 if(interaction!==null){if(!m||!interaction||Object.getPrototypeOf(interaction)!==Object.prototype||Object.keys(interaction).length!==2||!Number.isSafeInteger(interaction.index)||interaction.index<0||interaction.index>=m.labels.length||typeof interaction.locked!=='boolean')return null;selected=interaction.index;context.push('Выбранная дата: '+m.labels[selected]+' · '+(interaction.locked?'зафиксирована':'не зафиксирована')+' · наблюдения: '+(m.series[0].values[selected]??'—'));}
 if(kind==='chart'&&!chart)return null;
 return {title:'SUPER PROдажник · '+table.title+' · аудит',context,chart,table,selected,m};
 }catch(_){return null;}
}
function exportText(d,s,q,section,rights,interaction=null){
 const m=model(d,s,q,section,'text',rights,interaction);if(!m)return null;
 const safe=x=>x===null?'—':typeof x==='number'?String(x):(/^[=+\-@\t\r\n]/.test(String(x).trimStart())?"'":"")+String(x).replace(/[\t\r\n]/g,' ');
 return [m.title,...m.context,...[m.chart,m.table].filter(Boolean).flatMap(t=>[t.title,t.headers.map(safe).join('\t'),...t.rows.map(r=>r.map(safe).join('\t'))])].map(x=>x.replace(/[\r\n]/g,' ')).join('\n');
}
module.exports={compose,model,exportText};
