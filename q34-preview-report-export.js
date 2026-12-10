/* Explicit projected report fields only; no raw identifiers, tokens or avatar bytes. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.Q34PreviewReportExport=factory();})(typeof globalThis==='object'?globalThis:this,function factory(){
 'use strict';
 const titles={attachmentReview:'Комментарии по чекам',attachmentHistory:'История комментариев',attachment:'Аттачмент',point:'Мой салон',personal:'Личные показатели',managerPersonal:'Личные показатели руководителя',team:'Команда',motivation:'Мотивация',rut:'Мотивация РТТ/УТТ — снимок',rutScenario:'Мотивация РТТ/УТТ — сценарий',tmRating:'Рейтинг',vmrOfficial:'Официальный ВМР',vmrManual:'Ручной ВМР',vmrAnalytics:'Аналитика ВМР',vmrCoach:'Отработки ВМР',dov:'ДОВ',dovHistory:'История ДОВ',pulse:'Weekly Pulse',receiptAnalytics:'Аналитика чеков',receiptTasks:'Задания по чекам',receiptHistory:'История чека'};
 const labels={sim:'SIM',phones:'Телефоны',acc:'Аксессуары',serv:'Услуги',ins:'Страховки',credRev:'Кредитная выручка',creditApps:'Кредитные заявки',sellOut:'Sell-out',combo:'Комбо',bp:'Кнопочные телефоны',packages:'Пакеты',insuranceShare:'Доля страхования',sim1:'SIM 1',sim2:'SIM 2',simT:'SIM всего',mnp:'MNP',shpd:'ШПД'};
 const units={rub:'₽',count:'шт.',percent:'%'},status={passed:'Выполнено',failed:'Не выполнено',unknown:'Не подтверждено',review:'На разбор',closed:'Закрыто',violation:'Нарушение подтверждено',stale:'Устарело',no_current_comment:'Без комментария',criterion_passed:'Критерий выполнен',criterion_failed:'Критерий не выполнен',pending:'Ожидание'};
 const device={smart:'Смартфоны',key:'Кнопочные телефоны',mixed:'Смешанные',unknown:'Неизвестный тип'};
 const v=x=>x==null?null:typeof x==='number'?Number.isFinite(x)?x:null:typeof x==='string'?x:typeof x==='boolean'?x?'Да':'Нет':null;
 const supported=id=>Object.prototype.hasOwnProperty.call(titles,id);
 function project(id,d){
  if(!supported(id)||!d||d.productionReady!==false||typeof d.period!=='string')return null;
  const rows=[],context=['ТЕСТОВЫЕ ДАННЫЕ · не начисление зарплаты','Период: '+d.period];
  if(d.asOf||d.date)context.push('Дата источника: '+(d.asOf??d.date));
  const add=(section,subject,name,value,unit='')=>rows.push([section,subject??'',name,v(value),unit]);
  const fields=(section,subject,o,spec)=>{for(const [k,label,unit] of spec)add(section,subject,label,o?.[k],unit);};
  const page=()=>{context.push('Страница '+d.page+' из '+d.pages+' · всего записей: '+d.total);};
  const personal=()=>{const name=d.profile.name;context.push(name+' · '+d.profile.role);fields('Личные показатели',name,d.work,[['hours','Часы','ч'],['mainHours','Часы в основном салоне','ч'],['mainSalon','Основной салон'],['salonCount','Количество салонов','шт.']]);add('Личные показатели',name,'Предварительный бонус',d.salesBonusEstimate,'₽');for(const s of d.shops){add('Торговые точки',s.name,'Код',s.code);add('Торговые точки',s.name,'Оператор',s.brand);}};
  const kpi=e=>{if(e.asOf)context.push('Экономический блок на '+e.asOf);for(const s of e.shops)for(const [k,m] of Object.entries(s.metrics??{})){add('Экономика',s.name,(labels[k]??k)+' · план',m.plan,units[m.unit]??'');add('Экономика',s.name,(labels[k]??k)+' · факт',m.fact,units[m.unit]??'');}for(const s of e.missing??[])add('Экономика',s.name,'Источник не подтверждён',null);};
  const stat=(group,subject,s)=>fields(group,subject,s,[['count','Количество','шт.'],['average','Средний балл','%'],['passed','Порог пройден','шт.'],['below','Ниже порога','шт.']]);
  const review=(group,subject,r)=>{if(!r)return;fields(group,subject,r,[['reasonLabel','Причина'],['comment','Комментарий'],['commentRole','Роль автора'],['commentAt','Дата комментария'],['decisionAt','Дата решения'],['evidence','Обоснование']]);add(group,subject,'Решение',r.decision?status[r.decision]??r.decision:null);};
  switch(id){
   case 'personal':case 'managerPersonal':personal();break;
   case 'point':
    context.push('Основная точка по фактическим часам; пропуски не равны нулю; сумма наблюдений не полный факт');
    for(const r of d.directions){const sub=labels[r.id]??r.id,u=units[r.unit];add('Месячный итог',sub,'План месяца',r.plan,u);add('Месячный итог',sub,'Факт',r.fact,u);add('Месячный итог',sub,'Выполнение',r.pct,'%');add('Месячный итог',sub,'Наблюдаемая сумма',r.observedSubtotal,u);add('Месячный итог',sub,'Дней с данными',r.observedDays,'шт.');add('Месячный итог',sub,'Дней в источнике',d.day,'шт.');r.actual.forEach((v,i)=>add('Факт по дням',sub,String(i+1).padStart(2,'0')+'.'+d.period.slice(5),v,u));}context.push('Салон: '+d.shop.name);break;
   case 'team':
    context.push('Полнота состава не подтверждена');for(const r of d.rows){const sub=r.name;fields('Команда',sub,r,[['role','Роль'],['salon','Основной салон'],['hours','Часы','ч'],['mainHours','Часы в основном салоне','ч'],['salonCount','Салонов','шт.'],['salesBonusEstimate','Предварительный бонус','₽']]);}break;
   case 'motivation':{
    personal();const m=d.motivation;
    if(m.role==='СП'){
     const a=m.additional;fields('СП','Итог',a,[['budget','Бюджет','₽'],['confirmedSubtotal','Подтверждённый промежуточный итог','₽'],['upper','Верхняя граница','₽'],['earned','Итог','₽'],['dovPct','ДОВ','%']]);
     for(const r of a.rows){fields('СП',r.label,r,[['budget','Бюджет','₽'],['earned','Начисление','₽']]);add('СП',r.label,'Статус',status[r.status]??r.status);}
    }else{
     context.push('Право на защиту и начисление не подтверждены');const p=m.protection,k=m.multiplier;
     fields('Защита','Условия',p,[['grade','Грейд'],['rate','Ставка защиты','₽/ч'],['hours','Часы','ч'],['protectedHours','Защищённые часы','ч'],['minimum','Минимум','₽'],['topUpIfEligible','Доплата при подтверждении права','₽'],['baseIfEligible','База при подтверждении права','₽'],['base','Подтверждённая база','₽']]);
     fields('Мультипликатор','Итог',k,[['coefficient','Коэффициент'],['low','Нижняя граница'],['high','Верхняя граница'],['adjusted','Итог с мультипликатором','₽'],['conditionalAdjusted','Условный итог','₽'],['operator','Оператор'],['operatorAsOf','Дата оператора']]);
     for(const r of k.rows)fields('Мультипликатор',r.label,r,[['pct','Выполнение','%'],['delta','Влияние','п.п.'],['min','Минимальное влияние','п.п.'],['max','Максимальное влияние','п.п.']]);
     for(const r of k.focus){add('Фокусные KPI',r.label,'Наблюдаемое выполнение',r.observed?.pct,'%');add('Фокусные KPI',r.label,'Подтверждённое выполнение',r.metric?.pct,'%');}
     for(const r of k.recommendations){add('Рекомендации ПТТ',r.label,'Цель',r.target,'%');add('Рекомендации ПТТ',r.label,'Не хватает',r.gap,r.unit);fields('Рекомендации ПТТ',r.label,r,[['gain','Влияние на бонус','₽'],['gainLow','Нижняя граница влияния','₽'],['gainHigh','Верхняя граница влияния','₽']]);}
    }break;}
   case 'rut':case 'rutScenario':
    context.push('Снимок / фиксированный тестовый сценарий, не расчёт зарплаты');add('Итог','Сценарий','Итог сценария',d.scenarioTotal,'₽');fields('Итог','Коэффициенты',d.totals,[['salary','Оклад','₽'],['sales','Личные продажи','₽'],['rawBonusBeforeFloor','Бонус до ограничения','₽'],['bonusBeforeModifiers','Бонус до коэффициентов','₽'],['chs','Коэффициент ЧС'],['intensive','Управленческий интенсив'],['bonusAfterModifiers','Бонус после коэффициентов','₽']]);
    fields('База','Условия',d.base,[['grade','Грейд'],['category','Категория'],['cap','Лимит личных продаж','₽'],['hours','Часы','ч'],['normHours','Норма часов','ч']]);
    for(const r of d.blocks){add('Блоки',r.label,'Сумма',r.amount,'₽');add('Блоки',r.label,'Источник',r.source);}
    for(const r of d.economic.rows)fields('Экономика',r.label,r,[['budget','Бюджет','₽'],['pct','Выполнение','%'],['factor','Коэффициент'],['efficiency','Эффективность'],['earned','Бонус','₽']]);
    for(const r of d.administrative.rows)fields('Административный блок',r.salon+' · '+r.label,r,[['budget','Бюджет','₽'],['earned','Ручная сумма','₽']]);
    for(const r of d.operator.rows){const sub=r.salon+' · '+r.label;add('Операторский блок',sub,'Выполнение',r.pct,'%');add('Операторский блок',sub,'Статус',r.closed===null?'Не подтверждено':r.closed?'Выполнено':'Не выполнено');}
    for(const r of d.blacklist.rows)fields('ЧС',r.label,r,[['delta','Изменение коэффициента'],['min','Минимум'],['max','Максимум']]);break;
   case 'tmRating':{
    const n=d.nominations.find(x=>x.id===d.selected);if(!n)return null;context.push('Номинация: '+n.tab+' · '+n.basis,'Звание лидера не подтверждено');for(const r of n.rows){add('Рейтинг',r.name,'Место',r.place);add('Рейтинг',r.name,'Показатель',r.score,units[n.unit]??'');}break;}
   case 'vmrOfficial':case 'vmrManual':{
    const manual=id==='vmrManual';context.push(manual?'Ручные замеры не входят в бонус':'Официальные замеры · порог 80%');
    for(const r of d.rows){const sub=r.date+' · '+r.shop+' · '+(manual?r.author:r.name);add('Замер',sub,'Баллы',r.score,'%');add('Замер',sub,'Результат',r.score>=80?'Порог пройден':'Ниже порога');for(const [k,a] of Object.entries(r.answers??{}))add('Критерии',sub,k,a);}
    break;}
   case 'vmrAnalytics':
    context.push('Сводка качества, не расчёт бонуса');for(const k of ['total','official','manual'])stat('Сводка',({total:'Все замеры',official:'Официальные',manual:'Ручные'})[k],d[k]);for(const r of d.shops)stat('По салонам',r.name,r);for(const r of d.days)stat('По дням',r.date,r);for(const [k,r] of Object.entries(d.criteria))fields('Критерии',k,r,[['count','Проверок','шт.'],['passed','Выполнено','шт.'],['rate','Доля','%']]);break;
   case 'vmrCoach':
    context.push('Назначение отработок отключено');for(const r of d.items){const sub=r.person+' · '+r.shop+' · '+r.criterion;fields('Отработка',sub,r,[['text','Задание'],['score','Первичный балл','%'],['baseDate','Дата замера']]);add('Отработка',sub,'Повторный балл',r.next?.score,'%');add('Отработка',sub,'Статус',status[r.status]??r.status);}break;
   case 'dov':case 'dovHistory':
    context.push('Ручной показатель, порог для мотивации СП — 90%; начисление не подтверждено');fields('ДОВ',d.salon,d,[['pct','Показатель ДОВ','%'],['revision','Ревизия']]);if(id==='dovHistory'){context.push(d.historyComplete?'Журнал полностью доступен':'История неполная');for(const r of d.history)fields('История ДОВ','Ревизия '+r.revision,r,[['before','Было','%'],['after','Стало','%'],['at','Дата']]);}break;
   case 'pulse':{
    for(const s of d.inventory.shops)d.inventory.periods.forEach((p,i)=>add('Инвентаризация',s.name,p.label,s.values[i]));kpi(d.economics);const x=d.economicDetails;
    if(x.sourceStatus==='unavailable')add('Детальные показатели','','Источник',null);
    const cmp=(sub,k,r)=>fields('Сравнения',sub+' · '+k,r,[['baseline','База','₽'],['currentForecast','Текущий прогноз','₽'],['changePct','Изменение','%']]);
    for(const s of x.shops){fields('Трафик',s.name,s.traffic,[['plan','План','шт.'],['fact','Факт','шт.']]);fields('Конверсия',s.name,s.conversion,[['plan','План','%'],['fact','Факт','%']]);add('Телефоны',s.name,'Средняя цена',s.averagePhonePrice,'₽');fields('Кредит',s.name,s.credit,[['plan','План','шт.'],['fact','Факт','шт.'],['completionPct','Выполнение','%']]);cmp(s.name,'L4L',s.l4l);cmp(s.name,'M2M',s.m2m);}
    cmp('Территория','L4L',x.comparisonTotals.l4l);cmp('Территория','M2M',x.comparisonTotals.m2m);
    const manual={sim_stock:'Остатки SIM',cleaning:'Уборка',unregistered:'Незарегистрированные',topups:'Пополнения',applications:'Заявки',credit_contracts:'Кредитные договоры',combo:'Комбо',sold_unregistered:'Проданные незарегистрированные'};
    for(const k of d.manualSections)add('Ручные разделы','',manual[k]??k,null);break;}
   case 'attachment':{
    context.push('Наблюдаемые данные, полнота источника не подтверждена. Применение акций неизвестно. Автоматические нарушения отключены.');
    if(d.filter.week)context.push('Неделя с '+d.filter.week);
    if(d.filter.codes)context.push('Точки: '+d.shops.map(s=>s.name).join(', '));
    if(d.filter.manager)context.push('РТТ/УТТ: '+(d.managers.find(m=>m.key===d.filter.manager)?.name??'Не подтверждено'));
    if(d.sourceIssues)context.push('Часть неоднозначных чеков исключена.');
    const put=(sub,o)=>{const a=o.smart.attachment,p=o.key.promotion;fields('Смартфоны',sub,a,[['smartphones','Смартфоны','шт.'],['addOns','Дополнительные товары','шт.'],['eligibleChecks','Чеки для оценки','шт.'],['withoutQualifiedAddOns','Без квалифицированных дополнений','шт.'],['itemsPerSmartphone','Аттачмент']]);add('Смартфоны',sub,'Проникновение',a.penetration===null?null:a.penetration*100,'%');fields('Кнопочные телефоны · акции',sub,p,[['applied','Применено акций','шт.'],['missed','Пропущено акций','шт.'],['unknown','Неизвестный статус акции','шт.']]);add('Классификация',sub,'Смешанные чеки',o.mixed.checks,'шт.');add('Классификация',sub,'Не классифицированы',o.unknown.checks,'шт.');};
    put('Итого',d.total);for(const s of d.shops)put(s.name,s.devices);for(const w of d.weeks)put(w.week,w.devices);break;}
   case 'receiptAnalytics':{
    context.push('Применение акций не подтверждено. Автоматические нарушения отключены.');
    const stats=(sub,o)=>{for(const [k,r] of Object.entries(o)){const name=sub+' · '+(device[k]??k);fields('Чеки',name,r,[['checks','Чеки','шт.'],['phoneOnly','Без доп. товаров','шт.']]);if(r.attachment){fields('Смартфоны',name,r.attachment,[['smartphones','Смартфоны','шт.'],['addOns','Доп. товары','шт.'],['eligibleChecks','Чеки для оценки','шт.'],['withoutQualifiedAddOns','Без квалифиц. дополнений','шт.'],['itemsPerSmartphone','Аттачмент']]);add('Смартфоны',name,'Проникновение',r.attachment.penetration===null?null:r.attachment.penetration*100,'%');}if(r.promotion)fields('Кнопочные телефоны',name,r.promotion,[['applied','Применено акций','шт.'],['missed','Пропущено акций','шт.'],['unknown','Неизвестно','шт.']]);}};
    stats('Итого',d.total);for(const s of d.shops)stats(s.name,s.devices);for(const w of d.weeks)stats(w.week,w.devices);break;}
   case 'attachmentReview':case 'receiptTasks':
    page();context.push('Автоматические нарушения отключены');for(const [i,r] of d.rows.entries()){const sub='Чек '+(i+1)+' · '+r.date+' · '+r.shop;add('Задания',sub,'Сотрудник',r.employee);add('Задания',sub,'Устройство',device[r.type]);add('Задания',sub,'Статус',status[r.reviewStatus]??r.reviewStatus);review('Задания',sub,r.review);}if(d.repeated){add('Нарушения','Итого','Подтверждено',d.repeated.confirmed,'шт.');for(const r of d.repeated.employees)fields('Повторные нарушения',r.employee,r,[['count','Количество','шт.'],['latest','Последнее нарушение']]);}break;
   case 'attachmentHistory':case 'receiptHistory':
    page();context.push('Только текущая доступная история; старый журнал не включён');for(const [i,r] of d.rows.entries()){const sub='Версия '+(i+1)+' · '+(r.current?'текущая':'предыдущая');fields('История',sub,r.comment,[['reasonLabel','Причина'],['text','Комментарий'],['role','Роль'],['at','Дата']]);add('История',sub,'Решение',r.decision?status[r.decision.result]??r.decision.result:'Ожидается');if(r.decision)fields('История',sub,r.decision,[['evidence','Обоснование'],['at','Дата решения']]);}break;
  }
  return {title:'SUPER PROдажник · '+titles[id],context,chart:null,table:{title:titles[id],headers:['Раздел','Объект','Показатель','Значение','Ед.'],rows},selected:null,m:null};
 }
 return Object.freeze({supported,project});
});
