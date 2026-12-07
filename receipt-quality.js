(function(root){
  'use strict';
  const issues={
    shop_missing:['Нет салона','Проверьте поле «Торговая точка» в выгрузке.'],
    shop_unbound:['У салона нет однозначной привязки к ТМ','Сверьте название салона и закрепление в KPI ОСС.'],
    employee_missing:['Не указан продавец','Проверьте продавца в чеке 1С.'],
    employee_unbound:['Продавец не сопоставлен','Сверьте ФИО в выгрузке и на листе «Доступ». Не назначайте чек по одной фамилии.'],
    employee_conflict:['В чеке несколько продавцов','Сверьте строки чека в 1С; автоматически продавец не назначен.'],
    check_missing:['Нет номера чека','Нельзя надёжно сгруппировать строку с другими позициями.'],
    date_invalid:['Не распознана дата чека','Сверьте поле «Дата время чека».'],
    line_incomplete:['Позиция заполнена неполностью','Сверьте номенклатуру, количество и сумму.']
  };
  const n=v=>new Intl.NumberFormat('ru-RU').format(Number(v)||0);
  const day=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'')?v.split('-').reverse().join('.'):String(v||'');
  function stamp(v,tz){
    try{
      const t=new Date(v);
      return v&&Number.isFinite(+t)?new Intl.DateTimeFormat('ru-RU',{dateStyle:'short',timeStyle:'short',timeZone:tz}).format(t):'время неизвестно';
    }catch(_){return 'время неизвестно';}
  }
  function importText(s){
    if(!s)return ['Нет данных о ходе выгрузки','Лист можно проверить, но размер последней выгрузки не подтверждён.'];
    const period=s.from&&s.to?' · период '+day(s.from)+'–'+day(s.to):'';
    const count='Записано строк: '+n(s.seen)+' из '+n(s.total)+period+'.';
    if(s.status==='complete')return ['Все порции получены',count];
    if(s.status==='partial')return ['Выгрузка не завершена',count+' Дождитесь окончания или проверьте задачу выгрузки.'];
    if(s.status==='rejected')return ['Выгрузка отклонена','Выгрузка подозрительно короткая: '+n(s.total)+' строк вместо '+n(s.oldRows)+'. По этой попытке лист не очищался.'];
    if(s.status==='legacy')return ['Есть отметка старой выгрузки','В отметке '+n(s.total)+' строк. Покрытие порций тогда не отслеживалось.'];
    return ['Полноту подтвердить не удалось','В истории есть пробелы. Проверьте задачу выгрузки.'];
  }
  const errors={
    auth:'Сессия истекла. Войдите снова.',
    forbidden:'Журнал доступен только ТМ.',
    busy:'Сейчас идёт запись выгрузки. Повторите проверку чуть позже.',
    source_missing:'Не найден лист «Группа товаров».',
    source_unavailable:'Не удалось прочитать лист «Группа товаров».',
    bad_request:'Журнал появится после обновления сервера.'
  };
  const sample=(filter='all',page=1)=>{
    const rows=[
      {check:'ДЕМО-3105',salon:'Мира 30а',date:'2026-12-05',row:37,lineCount:2,employeeLabels:['Продавец Демо'],reason:['employee_unbound'],receipt:true},
      {check:'ДЕМО-3104',salon:'Демо-салон без привязки',date:'2026-12-05',row:31,lineCount:1,employeeLabels:[],reason:['shop_unbound','employee_missing'],receipt:true},
      {check:'ДЕМО-3103',salon:'',date:'2026-12-04',row:18,lineCount:1,employeeLabels:['Иванов Демо'],reason:['shop_missing'],receipt:false},
      {check:'',salon:'Зорге 75',date:'',row:15,lineCount:1,employeeLabels:[],reason:['check_missing','date_invalid','line_incomplete'],receipt:false}
    ];
    return {sample:true,at:'2026-12-06T09:00:00Z',tz:'Europe/Moscow',bindings:true,first:'2026-12-01',last:'2026-12-05',knownIssues:2,unknownIssues:2,rawCount:83,receiptCount:43,
      filter,page:1,pages:1,rows:rows.filter(r=>filter==='all'||r.reason.includes(filter)),counts:Object.fromEntries(Object.keys(issues).map(k=>[k,{
        receipts:rows.filter(r=>r.receipt&&r.reason.includes(k)).length,lines:rows.filter(r=>!r.receipt&&r.reason.includes(k)).length
      }])),importStatus:{status:'partial',at:'2026-12-06T08:54:00Z',total:100,seen:83},history:[
        {status:'rejected',at:'2026-12-05T12:07:00Z',total:36,oldRows:210},
        {status:'complete',at:'2026-12-05T09:15:00Z',total:210,seen:210}
      ]};
  };
  function mount(el,{request,valid,onAuth}){
    if(!el)return;
    const dom=(tag,text,parent,classes)=>{
      const x=document.createElement(tag);if(classes)x.className=classes;if(text)x.textContent=text;parent?.appendChild(x);return x;
    };
    const btn=(label,parent,act)=>{const b=dom('button',label,parent,'chipb');b.type='button';b.onclick=act;return b;};
    el.replaceChildren();
    const layout=dom('div','',el,'stack rq-layout'), title=dom('div','',layout,'card rq-title');
    const titleText=dom('div','',title);
    dom('div','Контроль · только для ТМ',titleText,'eyebrow'); const heading=dom('h2','Журнал расхождений',titleText);heading.tabIndex=-1;
    const message=dom('div','',titleText,'sub rq-message');message.setAttribute('role','status');
    const refresh=btn('Обновить',title,()=>load(filter,page,null,true));
    const body=dom('div','',layout,'stack');
    let filter='all',page=1,seq=0,snapshotId='',lastData=null;
    async function load(newFilter,newPage,focus,refreshSnapshot=false){
      const run=++seq;
      refresh.disabled=true;
      const usingSnapshot=!!snapshotId&&!refreshSnapshot;
      const note=usingSnapshot?'Открываем страницу журнала…':'Читаем лист и проверяем привязки…';
      const loader=globalThis.SiteBootLoader;
      const wait=run===1?loader?.wait?.('receiptquality',note):null;
      const done=run>1?loader?.track?.(layout,'receiptquality',note):null;
      if(wait)body.innerHTML=wait;
      else if(!done)message.textContent=note;
      body.setAttribute('aria-busy','true');
      let data;try{data=await request({action:'receipt_quality',filter:newFilter,page:newPage,
        ...(usingSnapshot?{snapshotId}:{ }),...(refreshSnapshot?{refreshSnapshot:true}:{})});}catch(_){}finally{done?.();}
      if(seq!==run||!body.isConnected||!valid())return;
      refresh.disabled=false;body.removeAttribute('aria-busy');
      if(data?.error==='auth'){body.replaceChildren();lastData=null;snapshotId='';onAuth();return;}
      if(!data||data.error||!Array.isArray(data.rows)){
        const denied=data?.error==='forbidden';
        if(!lastData||denied){body.replaceChildren();lastData=null;snapshotId='';}
        else {const select=body.querySelector('[data-rq-reason]');if(select)select.value=filter;}
        message.textContent=(errors[data?.error]||'Журнал не загрузился. Повторите проверку.')+
          (lastData?' Показан снимок от '+stamp(lastData.at,lastData.tz)+'.':'');
        return;
      }
      body.replaceChildren();filter=data.filter;page=data.page;lastData=data;snapshotId=data.snapshotId||'';
      message.textContent=(data.sample?'Демонстрационные данные · ':'')+'Снимок от '+stamp(data.at,data.tz)+'.'+
        (snapshotId?' Для проверки изменений нажмите «Обновить».':'');
      draw(data);
      if(focus)body.querySelector(focus)?.focus({preventScroll:true});
    }
    function draw(data){
      const period=data.first?(day(data.first)+(data.last===data.first?'':' — '+day(data.last))):'Даты не найдены';
      const health=dom('section','',body,'card rq-block');
      const sheet=data.sourceView==='sheet';
      const historicalSheet=sheet&&(!data.importStatus||data.importStatus.status==='legacy');
      dom('h3',sheet?'Источник чеков':'Состояние выгрузки',health);
      if(sheet)dom('p','Лист «Группа товаров» · проверено '+stamp(data.at,data.tz)+'.',health,'sub');
      const [tag,desc]=historicalSheet
        ? ['Проверены строки в таблице', 'При ручном обновлении отметка DataLens не меняется. Журнал проверяет строки в листе, но не подтверждает полноту исходной выгрузки.']
        : importText(data.importStatus);
      const status=dom('strong',tag,health,'rq-label');status.dataset.state=data.importStatus?.status||'unknown';
      dom('p',desc,health);
      if(data.importStatus?.at)dom('p',historicalSheet
        ? 'Старая отметка DataLens: '+stamp(data.importStatus.at,data.tz)+' · '+n(data.importStatus.total)+' строк.'
        : 'Последнее событие DataLens: '+stamp(data.importStatus.at,data.tz)+'.',health,'sub');
      if(data.truncated)dom('p','Проверены первые 60 000 строк. Фактический размер всей выгрузки не подтверждён.',health,'rq-alert');
      else if(data.importStatus?.status==='complete' && data.importStatus.total!==data.rawCount)
        dom('p','Строк в листе сейчас '+n(data.rawCount)+', по журналу последней выгрузки '+n(data.importStatus.total)+'. Сверьте источник и ручные правки.',health,'rq-alert');
      if(!data.bindings)dom('p','Справочник закреплений KPI ОСС недоступен. Привязка салонов не проверялась.',health,'rq-alert');
      if(data.history?.length){
        const h=dom('details','',health,'rq-history');dom('summary','Последние попытки выгрузки',h);
        const ul=dom('ul','',h);
        data.history.forEach(s=>{const [key,label]=importText(s);const li=dom('li','',ul);dom('b',stamp(s.at,data.tz)+' · '+key,li);dom('p',label,li,'sub');});
      }
      const findings=dom('section','',body,'card rq-block');
      dom('h3','Чеки и строки на проверку',findings);
      dom('p',period+(sheet?' · Строк в листе: ':' · Строк в выгрузке: ')+n(data.rawCount)+' · Чеков с номером, салоном и датой: '+n(data.receiptCount),findings,'sub');
      const totals=dom('div','',findings,'rq-totals');
      for(const [number,label] of [[data.knownIssues,'чеков с расхождениями'],[data.unknownIssues,'строк без полного ключа чека']]){
        const item=dom('div','',totals);dom('strong',n(number),item);dom('span',label,item);
      }
      dom('p','Журнал не изменяет чеки, привязки или расчёты. Строки без даты, номера или салона показываются отдельно, а не складываются в вымышленные чеки.',findings,'sub');
      const controls=dom('div','',findings,'rq-controls');
      const label=dom('label','Причина',controls);
      const select=dom('select','',label);select.dataset.rqReason='';select.name='quality-reason';
      const all=dom('option','Все причины',select);all.value='all';
      for(const [k,[name]] of Object.entries(issues)){
        if(k==='shop_unbound'&&!data.bindings)continue;
        const c=data.counts?.[k]||{};
        const opt=dom('option',name+' · '+n(c.receipts)+' чек., '+n(c.lines)+' стр.',select);opt.value=k;
      }
      select.value=[...select.options].some(o=>o.value===data.filter)?data.filter:'all';
      select.onchange=()=>load(select.value,1,'[data-rq-reason]');
      if(!data.rows.length){dom('p',data.rawCount?(data.knownIssues||data.unknownIssues?'По этой причине расхождений нет.':'По проверенным правилам расхождений не найдено.'):'Нет строк для проверки. Это не подтверждение полноты выгрузки.',findings,'empty');return;}
      const list=dom('ul','',findings,'rq-list');list.setAttribute('aria-label','Расхождения в выгрузке');
      for(const r of data.rows){
        const li=dom('li','',list,'rq-record');
        const id=r.check ? 'Чек '+r.check : 'Строка '+n(r.row);
        dom('strong',id+(r.receipt?'':' · неполный ключ'),li);
        dom('span',[day(r.date)||'Дата не определена',r.salon||'Салон не указан',r.receipt?'первая строка '+n(r.row):'строка '+n(r.row),r.receipt?'позиций: '+n(r.lineCount):''].filter(Boolean).join(' · '),li,'sub');
        if(r.employeeLabels?.length)dom('span','Продавец в выгрузке: '+r.employeeLabels.join(', '),li,'sub');
        const reasons=dom('ul','',li,'rq-reasons');
        for(const k of r.reason||[]){
          if(!Object.hasOwn(issues,k))continue;
          const [,tip]=issues[k];const ri=dom('li','',reasons);dom('b',issues[k][0],ri);dom('span',tip,ri,'sub');
        }
      }
      if(data.pages>1){
        const nav=dom('nav','',findings,'rq-controls');nav.setAttribute('aria-label','Страницы журнала');
        const text=dom('span','Страница '+n(data.page)+' из '+n(data.pages),nav,'sub');text.tabIndex=-1;text.dataset.rqPage='';
        btn('Назад',nav,()=>load(filter,page-1,'[data-rq-page]')).disabled=data.page<=1;
        btn('Дальше',nav,()=>load(filter,page+1,'[data-rq-page]')).disabled=data.page>=data.pages;
      }
    }
    load('all',1);
  }
  root.ReceiptQuality={mount,sample};
})(globalThis);
