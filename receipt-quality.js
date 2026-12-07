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
    let filter='all',page=1,seq=0,lastData=null,verified=null,completeRows=null;
    let validUntil=0,nextVerify=0,rechecking=false,foregoing=false,denied=false;
    const alive=()=>body.isConnected&&valid();
    const matchesSnapshot=(a,b)=>a?.snapshotId&&a.snapshotId===b?.snapshotId&&a.at===b.at;
    const ok=data=>data&&!data.error&&Array.isArray(data.rows);
    const stale=data=>data?.fromPrepared===true && data.preparedStale===true;
    const safe=data=>data?.sourceView==='sheet' &&
      (stale(data)||typeof data.snapshotId==='string'&&data.snapshotId) &&
      data.bindings===true && data.truncated===false &&
      (!data.importStatus||['legacy','complete'].includes(data.importStatus.status));
    const reset=()=>{lastData=null;verified=null;completeRows=null;validUntil=0;};
    function remember(data){
      if(!safe(data)||!matchesSnapshot(verified,data))completeRows=null;
      verified=data;
      const at=Date.parse(data.verifiedAt||data.at);
      validUntil=safe(data)&&Number.isFinite(at)
        ? stale(data)?Date.now()+45000:Math.min(at+60000,Date.now()+45000):0;
      if(safe(data)&&data.filter==='all'&&data.page===1&&data.pages===1&&
        Number.isSafeInteger(data.matched)&&data.matched===data.rows.length)
        completeRows=data.rows;
    }
    function localPage(reason,wantedPage){
      if(!safe(verified)||Date.now()>=validUntil||(reason!=='all'&&!Object.hasOwn(issues,reason)))return null;
      let rows;
      if(completeRows!==null)rows=reason==='all'?completeRows:completeRows.filter(r=>Array.isArray(r.reason)&&r.reason.includes(reason));
      else if(reason!=='all'&&verified.counts?.[reason]?.receipts===0&&verified.counts?.[reason]?.lines===0)rows=[];
      else return null;
      const pages=Math.max(1,Math.ceil(rows.length/50)), p=Math.min(pages,Math.max(1,wantedPage));
      return {...verified,filter:reason,page:p,pages,matched:rows.length,rows:rows.slice((p-1)*50,p*50)};
    }
    function activeItem(){
      const e=document.activeElement;
      if(!body.contains(e))return null;
      if(e.matches('[data-rq-reason]'))return '[data-rq-reason]';
      if(e.matches('[data-rq-page],.rq-controls button'))return '[data-rq-page]';
      return null;
    }
    function show(data,focus){
      body.replaceChildren();filter=data.filter;page=data.page;lastData=data;
      const time=stamp(data.at,data.tz);
      message.textContent=stale(data)
        ? 'Показан снимок от '+time+'. Проверяем актуальность…'
        : (data.sample?'Демонстрационные данные · ':'')+'Снимок от '+time+'.'+
          (data.verifiedAt?' Изменения проверены в '+stamp(data.verifiedAt,data.tz)+'.':'')+
          (data.snapshotId?' Для проверки изменений нажмите «Обновить».':'');
      draw(data);
      if(focus)(body.querySelector(focus)||heading).focus({preventScroll:true});
    }
    function reject(data){
      if(data?.error!=='auth'&&data?.error!=='forbidden')return false;
      denied=true;seq++;reset();body.replaceChildren();body.removeAttribute('aria-busy');refresh.disabled=true;
      message.textContent=errors[data.error];
      if(data.error==='auth')onAuth();
      return true;
    }
    async function recheck(){
      if(rechecking||foregoing||denied||Date.now()<nextVerify||!safe(verified))return;
      rechecking=true;nextVerify=Date.now()+20000;
      const run=seq, before=verified;
      let data;
      try{data=await request({action:'receipt_quality',filter:'all',page:1,
        ...(stale(before)?{refreshSnapshot:true}:{snapshotId:before.snapshotId})});}catch(_){}
      finally{rechecking=false;}
      if(!alive()||denied||reject(data)||seq!==run)return;
      if(!ok(data)){
        validUntil=0; // keep the dated view, but do not use it to answer new filter selections
        message.textContent=(errors[data?.error]||'Не удалось проверить актуальность.')+
          ' Показан снимок от '+stamp(lastData.at,lastData.tz)+'.';
        return;
      }
      const changed=!matchesSnapshot(before,data);
      remember(data);
      if(!changed)return;
      const focus=activeItem(), reason=filter==='shop_unbound'&&!data.bindings?'all':filter;
      const wantedPage=reason===filter?page:1;
      const current=localPage(reason,wantedPage)||(reason==='all'&&wantedPage===1?data:null);
      if(current)show(current,focus);
      else load(reason,wantedPage,focus,false,true);
    }
    async function load(newFilter,newPage,focus,refreshSnapshot=false,serverOnly=false){
      if(denied||!alive())return;
      if(!refreshSnapshot&&!serverOnly&&!foregoing){
        const local=localPage(newFilter,newPage);
        if(local){show(local,focus);void recheck();return;}
      }
      const run=++seq;foregoing=true;
      refresh.disabled=true;
      const snapshotId=verified?.snapshotId;
      const usingSnapshot=!!snapshotId&&!refreshSnapshot;
      const note=usingSnapshot?'Открываем страницу журнала…':'Читаем лист и проверяем привязки…';
      const loader=globalThis.SiteBootLoader;
      const wait=run===1?loader?.wait?.('receiptquality',note):null;
      const done=run>1?loader?.track?.(layout,'receiptquality',note):null;
      if(wait)body.innerHTML=wait;
      else if(!done)message.textContent=note;
      body.setAttribute('aria-busy','true');
      let data;try{data=await request({action:'receipt_quality',filter:newFilter,page:newPage,
        ...(run===1?{preparedView:true}:{}),
        ...(usingSnapshot?{snapshotId}:{ }),...(refreshSnapshot?{refreshSnapshot:true}:{})});}catch(_){}finally{done?.();}
      if(!alive()||denied||reject(data)||seq!==run)return;
      foregoing=false;refresh.disabled=false;body.removeAttribute('aria-busy');
      if(!ok(data)){
        validUntil=0;
        if(!lastData){body.replaceChildren();reset();}
        else {const select=body.querySelector('[data-rq-reason]');if(select)select.value=filter;}
        message.textContent=(errors[data?.error]||'Журнал не загрузился. Повторите проверку.')+
          (lastData?' Показан снимок от '+stamp(lastData.at,lastData.tz)+'.':'');
        return;
      }
      remember(data);show(data,focus);
      if(stale(data))void recheck();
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
