(function () {
  'use strict';
  const P = globalThis.SuperPivot;
  const E = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const $tool = id => document.getElementById(id);
  const tm = () => !!(DATA && DATA.roleTitle === 'ТМ' && DATA.canLinks);
  const owner = () => store.get('login') || '';
  const operations = { sum: 'Сумма', avg: 'Среднее исходных строк', min: 'Минимум', max: 'Максимум', count: 'Количество строк', distinct: 'Уникальные сотрудники' };
  let state = { sequence: 0, owner: '', scope: '', source: 'sales', dataset: null, result: null, config: null };
  function pivotScope(){
    const a=typeof pivotAcceptedIdentity==='undefined'?null:pivotAcceptedIdentity, token=store.get('token'),login=owner();
    if(!tm()||!a||!token||!login||a.data!==DATA||a.token!==token||a.login!==login||$tool('app')?.hidden)return '';
    return pivotIdentityKey_(DATA,token,login)===a.key?a.key:'';
  }
  const pivotCurrent=()=>!!state.scope&&state.scope===pivotScope()&&state.owner===owner();
  const pivotReady=()=>pivotCurrent()&&!!state.result;
  window.addEventListener('storage',e=>{
    if(e.storageArea!==localStorage||(e.key!==null&&e.key!=='token'&&e.key!=='login')||(e.key!==null&&e.oldValue===e.newValue))return;
    state={sequence:state.sequence+1,source:'sales',owner:'',scope:'',dataset:null,result:null,config:null};
    const host=$tool('m-pivot');if(host){host.replaceChildren();if(!host.hidden)message(host,'Сеанс изменился. Обновите данные и откройте сводную снова.');}
  });
  const newTariffState = sequence => ({sequence,owner:'',data:null,edits:new Map(),discovery:'idle',busy:false,blocked:false,notice:''});
  let tariffState = newTariffState(0);
  const defaults = id => ({ row: 'salon', row2: '', col: id === 'sales' ? 'direction' : '', metric: id === 'vmr' ? 'score' : 'money', op: id === 'vmr' ? 'avg' : 'sum', filters: { from: '', to: '', field: '', value: '' } });
  const options = (values, selected) => values.map(([key, label]) => `<option value="${E(key)}"${key === selected ? ' selected' : ''}>${E(label)}</option>`).join('');
  const message = (host, text) => { if (host) host.innerHTML = `<div class="card empty" role="status">${E(text)}</div>`; };
  const errText = code => ({
    auth: 'Сессия истекла. Войдите снова.', forbidden: 'Раздел доступен только ТМ.', pivot_scope_changed:'Данные или доступ изменились. Обновите сайт и откройте сводную снова.',
    vmr_source: 'Не удалось прочитать источник ВМР. Обновите Apps Script и проверьте доступ к источнику.',
    missing_tariffs: 'В книге отсутствует лист «Разбивка по тарифам».', sales_tariffs_unavailable:'Не удалось проверить новые SIM-тарифы в продажах. Справочник доступен.', conflict: 'Справочник изменён другим пользователем. Обновите его перед сохранением.',
    unknown_group: 'Для выбранной группы нет настроенной ставки.', bad_addon: 'Проверьте группу и доплату абонемента.',
    bad_request: 'Сервер отклонил запрос. Проверьте конфигурацию и версию Apps Script.'
  }[code] || 'Не удалось загрузить данные. Повторите попытку.');
  async function dataset(id, force, scope) {
    if(pivotScope()!==scope)throw Error('auth');const token=store.get('token'),login=owner();
    // Sales use precisely the authorized payload this session already uses in «Месяц».
    // Changing source or explicitly refreshing keeps the original server check.
    const reuseSales=id==='sales'&&!force&&DATA?.canLinks&&DATA.roleTitle==='ТМ'&&
      LAST>0&&Date.now()-LAST<=120000&&Boolean(store.get('token'));
    const current=reuseSales?DATA:await api({action:'data',token});
    if(pivotScope()!==scope)throw Error('auth');
    if(!current||current.error) throw new Error(current&&current.error||'network');
    if(current.roleTitle!=='ТМ'||!current.canLinks) throw new Error('forbidden');
    if(pivotIdentityKey_(current,token,login)!==scope)throw Error('pivot_scope_changed');
    if (id === 'sales') return Object.assign(P.sales(current), { sourceName: 'Дневной факт салонов', note: 'Рубли и SIM считаются раздельно. Месячный план не дублируется по дням.' });
    if (id === 'vmr') {
      const [report,manual] = await Promise.all([
        api({action:'tm_report',name:'vmr',token,fresh:!!force}).catch(()=>null),
        api({action:'vmr_manual_get',token,statsOnly:true}).catch(()=>null)
      ]);
      if(pivotScope()!==scope || [report,manual].some(x=>x?.error==='auth')) throw new Error('auth');
      const official = report && !report.error && Array.isArray(report.grid) ? (report.grid.length?vmrParse(report.grid):[]) : null;
      const eligible = manual && !manual.error && manual.tm && Array.isArray(manual.items) ? manual : null;
      if (!official && !eligible) throw new Error(report?.error || 'vmr_source');
      const rows = vmrMergeRows(official||[],eligible,'tm');
      const status = [
        !official ? 'Анкеты ММБ недоступны.' : report?.truncated?'Источник ММБ ограничил число строк.':'',
        !eligible ? 'Ручные замеры недоступны.' : ''
      ].filter(Boolean).join(' ');
      return Object.assign(P.vmr(rows),{sourceName:'ВМР: анкеты ММБ и ручные замеры',note:'Среднее считается по отдельным проверкам, не как среднее средних. '+status,at:report?.at || manual?.at});
    }
    const report = await api({ action: 'tm_report', name:'dl', token, fresh: !!force });
    if(pivotScope()!==scope)throw Error('auth');
    if (!report || report.error) throw new Error(report && report.error || 'network');
    const rows = anParseDL(report.grid);
    if (!rows) throw new Error('schema');
    return Object.assign(P.employees(rows, current.month), {sourceName:report.name || 'Сотрудники ДЛ',note:report.truncated?'Источник ограничил строки: итог относится только к полученной выборке.':'Месячный факт из ДЛ. Привязка сотрудников и суммы наследуются из исходного отчёта.',at:report.at});
  }
  function savedViews() {
    try { const list = JSON.parse(store.get('pivotViews:' + owner()) || '[]'); return Array.isArray(list) ? list.slice(0, 20) : []; }
    catch (e) { return []; }
  }
  async function loadPivot(force, config) {
    const host = $tool('m-pivot'); if (!host) return;
    if (!tm()) { state.dataset = null; state.result = null; return message(host, 'Сводная таблица доступна только ТМ.'); }
    const scope=pivotScope();if(!scope){state.dataset=null;state.result=null;return message(host,'Сеанс изменился. Обновите данные и откройте сводную снова.');}
    const id = config && config.source || state.source || 'sales', login = owner(), sequence = ++state.sequence;
    state.dataset=null;state.result=null;
    const opening=globalThis.SiteBootLoader?.wait?.('pivot','Загружаем данные для сводной таблицы…'); if(opening)host.innerHTML=opening;else message(host,'Загружаем данные для сводной таблицы…');
    try {
      const data = await dataset(id, force, scope);
      if (pivotScope()!==scope || owner() !== login || sequence !== state.sequence) return;
      state = Object.assign(state, { owner: login, scope, source: id, dataset: data, result: null, config: config || (state.owner === login && state.source === id && state.config) || defaults(id) });
      renderPivot();
    } catch (e) {
      if (sequence !== state.sequence || owner() !== login || pivotScope()!==scope) return;
      state.dataset = null; state.result = null;
      host.innerHTML = `<div class="card"><h1>Сводная таблица</h1><p role="alert">${E(e.message === 'schema' ? 'Не распознана структура источника.' : errText(e.message))}</p><button type="button" class="chipb" id="pvRetry">Повторить загрузку</button></div>`;
      $tool('pvRetry').onclick = () => loadPivot(true, config);
    }
  }
  function renderPivot() {
    if (!pivotCurrent()) return;
    const host = $tool('m-pivot'), d = state.dataset, c = state.config, metrics = Object.entries(d.metrics).map(([k, m]) => [k, m.label]);
    if (!d.metrics[c.metric]) c.metric = metrics[0][0];
    if (!d.metrics[c.metric].ops.includes(c.op)) c.op = d.metrics[c.metric].ops[0];
    const dims = [['', 'Не выбрано']].concat(d.dims.map(k => [k, P.dimensions[k]]));
    const vals = field=>field ? [...new Set(d.records.map(r=>String(r[field]||'')).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ru',{numeric:true})) : [];
    const field=c.filters.field, filterValues=vals(field);
    const vmrFilters = state.source==='vmr' ? ['salon','employee','scenario','source','week'].map(key=>{
      const id='pvVmr-'+key, selected=c.filters.extra?.[key]||'';
      return `<label for="${id}">${E(P.dimensions[key])}</label><select id="${id}" data-pv-vmr="${key}">${options([['','Все значения']].concat(vals(key).map(v=>[v,v])),selected)}</select>`;
    }).join('') : '';
    host.innerHTML = `<div class="pv-app">
      <header class="pv-title"><div><span class="pv-eyebrow">Рабочее пространство ТМ</span><h1>Сводная таблица</h1><p>Выберите поля, задайте отбор и соберите свой отчёт.</p></div><button type="button" id="pvReload">Обновить источник</button></header>
      <div class="pv-selection"><span class="pv-status">Источник загружен</span><span>${E(d.sourceName)} · ${d.records.length} строк</span></div>
      <div class="pv-layout"><form id="pvForm" class="pv-builder">
        <h2>Поля сводной</h2>
        <label for="pvSource">Источник</label><select id="pvSource">${options([['sales', 'Продажи по салонам и дням'], ['employees', 'Сотрудники ДЛ'], ['vmr', 'Проверки ВМР']], state.source)}</select>
        <label for="pvRow">Строки</label><select id="pvRow">${options(dims, c.row)}</select>
        <label for="pvRow2">Второй уровень строк</label><select id="pvRow2">${options(dims, c.row2)}</select>
        <label for="pvCol">Столбцы</label><select id="pvCol">${options(dims, c.col)}</select>
        <label for="pvMetric">Показатель</label><select id="pvMetric">${options(metrics, c.metric)}</select>
        <label for="pvOp">Расчёт</label><select id="pvOp">${options(d.metrics[c.metric].ops.map(k => [k, operations[k]]), c.op)}</select>
        <h2>Отбор данных</h2>
        <label for="pvFrom">С даты</label><input id="pvFrom" type="date" value="${E(c.filters.from)}"${d.dated ? '' : ' disabled'}>
        <label for="pvTo">По дату включительно</label><input id="pvTo" type="date" value="${E(c.filters.to)}"${d.dated ? '' : ' disabled'}>
        <label for="pvFilter">Поле фильтра</label><select id="pvFilter">${options([['', 'Без фильтра']].concat(d.dims.map(k => [k, P.dimensions[k]])), field)}</select>
        <label for="pvValue">Значение</label><select id="pvValue"${field ? '' : ' disabled'}>${options([['', 'Все значения']].concat(filterValues.map(v => [v, v])), c.filters.value)}</select>
        ${vmrFilters}
        <button type="submit" class="pv-primary">Собрать сводную</button><button type="button" id="pvReset">Сбросить поля</button>
      </form><section class="pv-result" aria-label="Результат сводной">
        <div class="pv-actions"><button type="button" id="pvCsv">Скачать CSV</button><button type="button" id="pvCopy">Копировать таблицу</button></div>
        <p class="pv-note">${E(d.note)}</p><div id="pvSummary" class="pv-summary"></div><div id="pvError" role="alert"></div><p id="pvScrollHint" class="pv-scroll-hint" hidden>Листайте вправо, чтобы увидеть остальные столбцы</p><div id="pvTable" class="pv-table-wrap"></div>
        <div class="pv-save"><label for="pvName">Имя вида</label><input id="pvName" maxlength="60" placeholder="Например, продажи по салонам"><button type="button" id="pvSave">Сохранить вид</button><label for="pvViews">Мои виды</label><select id="pvViews">${options([['', 'Выберите сохранённый вид']].concat(savedViews().map((v, i) => [String(i), v.name])), '')}</select><button type="button" id="pvOpenView">Открыть вид</button></div>
        <p class="pv-note">Виды сохраняются только в этом браузере для вашего логина. В рабочую Google Таблицу ничего не записывается. Среднее и уникальные итоги считаются по исходным строкам, не как сумма или среднее видимых итогов.</p><div id="pvMessage" role="status"></div>
      </section></div></div>`;
    const read = () => ({ source: state.source, row: $tool('pvRow').value, row2: $tool('pvRow2').value, col: $tool('pvCol').value, metric: $tool('pvMetric').value, op: $tool('pvOp').value, filters: { from: $tool('pvFrom').value, to: $tool('pvTo').value, field: $tool('pvFilter').value, value: $tool('pvValue').value, extra:Object.fromEntries([...host.querySelectorAll('[data-pv-vmr]')].map(s=>[s.dataset.pvVmr,s.value])) } });
    $tool('pvForm').onsubmit = e => { e.preventDefault(); state.config = read(); buildPivot(); };
    $tool('pvSource').onchange = e => { state.source = e.target.value; state.config = null; loadPivot(false); };
    $tool('pvMetric').onchange = () => { const next = read(); next.op = d.metrics[next.metric].ops[0]; state.config = next; renderPivot(); };
    $tool('pvFilter').onchange = () => { const next = read(); next.filters.value = ''; state.config = next; renderPivot(); };
    $tool('pvReload').onclick = () => loadPivot(true, read());
    $tool('pvReset').onclick = () => { state.config = defaults(state.source); renderPivot(); };
    $tool('pvCsv').onclick = () => exportPivot();
    $tool('pvCopy').onclick = async () => {if(!pivotReady())return;const scope=state.scope;try {await navigator.clipboard.writeText(P.tsv(matrix()));if(pivotCurrent()&&state.scope===scope&&$tool('pvMessage'))$tool('pvMessage').textContent = 'Таблица скопирована.';} catch (e) {if(pivotCurrent()&&state.scope===scope&&$tool('pvMessage'))$tool('pvMessage').textContent = 'Не удалось скопировать. Используйте CSV.';} };
    $tool('pvSave').onclick = () => {
      if (!pivotReady()) return;
      const name = $tool('pvName').value.trim(); if (!name) { $tool('pvMessage').textContent = 'Укажите имя вида.'; return; }
      const views = savedViews().filter(v => v.name !== name); views.unshift({ name, config: read(), version: 1 });
      store.set('pivotViews:' + owner(), JSON.stringify(views.slice(0, 20))); state.config = read(); renderPivot(); $tool('pvMessage').textContent = 'Вид сохранён.';
    };
    $tool('pvOpenView').onclick = () => { const value = $tool('pvViews').value; if (value === '') return; const view = savedViews()[Number(value)]; if (view && view.version === 1) loadPivot(false, view.config); };
    buildPivot();
  }
  let pivotScrollObserver=null;
  function fitPivotScroll_(){
    pivotScrollObserver?.disconnect();
    const box=$tool('pvTable'), hint=$tool('pvScrollHint'), table=box?.querySelector('table');
    if(!box||!hint)return;
    const narrow=matchMedia('(max-width:700px)');
    const sync=()=>{
      const scrollable=!!(narrow.matches&&table&&box.scrollWidth>box.clientWidth+2);
      hint.hidden=!scrollable;
      if(scrollable){
        const atEnd=box.scrollLeft+box.clientWidth>=box.scrollWidth-2;
        const text=atEnd?'Листайте влево ←':'Листайте вправо →';
        if(hint.textContent!==text)hint.textContent=text;
      }
      if(scrollable){
        box.tabIndex=0;
        box.setAttribute('role','region');
        box.setAttribute('aria-label','Прокрутка сводной таблицы');
      }else{
        box.removeAttribute('tabindex');
        box.removeAttribute('role');
        box.removeAttribute('aria-label');
      }
      if(!hint.hidden)box.setAttribute('aria-describedby',hint.id);
      else box.removeAttribute('aria-describedby');
    };
    box.onscroll=sync;
    if(table&&typeof ResizeObserver==='function'){
      pivotScrollObserver=new ResizeObserver(sync);
      pivotScrollObserver.observe(box);
      pivotScrollObserver.observe(table);
    }
    sync();
  }
  function buildPivot() {
    if(!pivotCurrent()||!state.dataset)return;
    try {
      const r = P.build(state.dataset, state.config); state.result = r;
      $tool('pvError').textContent = '';
      const number = value => value == null ? '—' : new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(value);
      const quality = state.source==='vmr' && r.metric.field==='score' && typeof vmrLevel==='function';
      const metricValue = value=>quality ? vmrScoreText(value,2) : number(value);
      const cellValue = value=>quality ? `<span data-vmr-level="${vmrLevel(value)}" title="${E(vmrState(value))}"><span aria-hidden="true">${vmrScoreIcon(value)}</span> ${metricValue(value)}<span class="vmr-a11y"> · ${E(vmrState(value))}</span></span>` : number(value);
      $tool('pvSummary').innerHTML = `<span>Строк в выборке <b>${r.count}</b></span><span>Групп <b>${r.rows.length}</b></span><span>${E(operations[r.op])} <b>${metricValue(r.total)}${quality?'':' '+E(r.metric.unit)}</b></span>${quality?`<span>Порог ${REV_LOW}% · ${E(vmrState(r.total))}</span>`:''}`;
      $tool('pvTable').innerHTML = !r.rows.length ? '<p class="pv-empty">По выбранным условиям данных нет. Измените отбор или источник.</p>' : `<table><caption>${E(r.metric.label)} · ${E(operations[r.op])}</caption><thead><tr><th scope="col">${E(r.rowFields.map(k => P.dimensions[k]).join(' / ') || 'Группа')}</th>${r.cols.map(([, k]) => `<th scope="col">${E(k.join(' / ') || r.metric.label)}</th>`).join('')}<th scope="col">Итого</th></tr></thead><tbody>${r.rows.map(([, key], i) => `<tr><th scope="row">${E(key.join(' / ') || 'Итого')}</th>${r.cells[i].map(v => `<td>${cellValue(v)}</td>`).join('')}<td class="pv-total">${cellValue(r.rowTotals[i])}</td></tr>`).join('')}</tbody><tfoot><tr><th scope="row">Итого</th>${r.colTotals.map(v => `<td>${cellValue(v)}</td>`).join('')}<td>${cellValue(r.total)}</td></tr></tfoot></table>`;
      $tool('pvCsv').disabled = $tool('pvCopy').disabled = !r.rows.length;
    } catch (e) {
      state.result = null; $tool('pvTable').innerHTML = ''; $tool('pvSummary').innerHTML = '';
      $tool('pvError').textContent = e.message; $tool('pvCsv').disabled = $tool('pvCopy').disabled = true;
    }
    fitPivotScroll_();
  }
  function matrix() {
    const r = state.result; if (!pivotReady()) return [];
    return [[r.rowFields.map(k => P.dimensions[k]).join(' / ') || 'Группа', ...r.cols.map(([, key]) => key.join(' / ') || r.metric.label), 'Итого'],
      ...r.rows.map(([, key], i) => [key.join(' / ') || 'Итого', ...r.cells[i], r.rowTotals[i]]), ['Итого', ...r.colTotals, r.total]];
  }
  function exportPivot() {
    if (!pivotReady()) return;
    const url = URL.createObjectURL(new Blob([P.csv(matrix())], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a');
    a.href = url; a.download = 'Сводная_' + state.source + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const tariffOwner = () => JSON.stringify([owner(),store.get('token'),DATA?.roleTitle,DATA?.accessRevision||'']);
  function tariffLive(work){return tm()&&work===tariffState&&work.owner===tariffOwner()&&!$tool('app')?.hidden;}
  const splitTariffs = data => !!(data?.catalogRevision && ['catalog','discovery'].includes(data.view));
  async function loadTariffs(force) {
    const host = $tool('m-tariffs'); if (!host) return;
    if (!tm()) { tariffState=newTariffState(tariffState.sequence+1); return message(host,'Группы тарифов доступны только ТМ.'); }
    const current=tariffState,login=tariffOwner();
    if(current.owner===login&&(current.busy||!force&&(current.loading||current.discovering||current.edits.size)))return;
    const work=tariffState=newTariffState(current.sequence+1);
    work.owner=login;work.loading=true;
    const opening=globalThis.SiteBootLoader?.wait?.('tariffs','Загружаем справочник тарифов…');
    if(opening)host.innerHTML=opening;else message(host,'Загружаем справочник тарифов…');
    try {
      const data=await api({action:'tariffs_get',view:'catalog',token:store.get('token'),fresh:!!force});
      if(!tariffLive(work))return;
      if(!data||data.error||!Array.isArray(data.rows))throw new Error(data?.error||'network');
      work.data=data;work.discovery=splitTariffs(data)?'idle':'legacy';renderTariffs();
    }catch(e){
      if(!tariffLive(work))return;
      work.data=null;
      host.innerHTML=`<div class="card"><h1>Группы тарифов</h1><p role="alert">${E(errText(e.message))}</p><button type="button" class="chipb" id="tfRetry">Повторить загрузку</button></div>`;
      $tool('tfRetry').onclick=()=>loadTariffs(true);
    }finally{work.loading=false;}
  }
  async function findTariffOffers(){
    const work=tariffState,data=work.data;
    if(!tariffLive(work)||work.discovering||work.busy||work.blocked||!splitTariffs(data)||[...work.edits.keys()].some(n=>n<0))return;
    work.discovery='pending';work.discovering=true;work.notice='';
    // Results remain usable while this separate, potentially slow read runs.
    renderTariffs($tool('tfSearch')?.value);
    try{
      const result=await api({action:'tariffs_get',view:'discovery',catalogRevision:data.catalogRevision,token:store.get('token'),fresh:true});
      if(!tariffLive(work)||work.busy||work.blocked)return;
      if(result?.error)throw new Error(result.error);
      if(result?.view!=='discovery'||result.catalogRevision!==data.catalogRevision||!Array.isArray(result.rows))throw new Error('conflict');
      work.data=result;work.discovery='complete';
    }catch(e){
      if(!tariffLive(work)||work.busy||work.blocked)return;
      work.discovery='failed';work.notice=errText(e.message);
    }finally{
      work.discovering=false;
      if(tariffLive(work)&&!work.busy)renderTariffs($tool('tfSearch')?.value);
    }
  }
  function renderTariffs(query,restore) {
    const host=$tool('m-tariffs'),work=tariffState,data=work.data;
    if(!tariffLive(work)||!data)return;
    const q = String(query || '').trim().toLowerCase(), rows = data.rows;
    const active=document.activeElement, within=host.contains(active);
    const prior=within&&active?.dataset?.tfRow?`[data-tf-row="${active.dataset.tfRow}"][data-tf-key="${active.dataset.tfKey}"]`:
      within&&active?.id==='tfSearch'?'#tfSearch':'';
    const caret=prior==='#tfSearch'?[active.selectionStart,active.selectionEnd]:null;
    const discoveryNote=work.discovering?globalThis.SiteBootLoader?.notice?.('tariffs','Проверяем продажи. Справочник уже доступен.'):'';
    host.innerHTML = `<div class="pv-app"><header class="pv-title"><div><span class="pv-eyebrow">Настройка расчётов ТМ</span><h1>Группы тарифов</h1><p>Назначьте тарифной номенклатуре группу из действующего справочника ставок.</p></div><button type="button" id="tfReload"${work.busy?' disabled':''}>Обновить справочник</button></header>
      <p class="pv-note">${DEMO ? 'Демо: изменения не записываются в Google Таблицу и не меняют условные бонусы демо.' : 'Существующие тарифы: меняются только группа и абонемент. Новые тарифы из продаж добавляются в справочник после вашего сохранения. Ставки не изменяются.'} Тарифы без группы и с ошибками показаны для ручного назначения. Доплата абонемента применяется только для группы «Золото / Комбо сим 3 мес».</p>
      ${(data.diagnostics || []).length ? '<p role="alert">Не удалось прочитать тарифы из продаж. Показан доступный справочник; обновите источник, чтобы проверить новые тарифы.</p>' : ''}
      ${splitTariffs(data)?`<div class="pv-actions"><button type="button" id="tfFind"${work.discovering||work.busy||work.blocked||[...work.edits.keys()].some(n=>n<0)?' disabled':''}>Найти новые SIM-тарифы</button><span class="pv-note" role="status">${work.discovery==='pending'?(discoveryNote?'':'Проверяем продажи. Справочник уже доступен.'):work.discovery==='complete'?'Новых позиций в продажах: '+rows.filter(r=>r.missing).length+'.':'Поиск по продажам запускается отдельно. Изменения в справочнике доступны сразу.'}</span></div>`:''}
      ${discoveryNote||''}
      <div class="pv-actions"><label for="tfSearch">Найти тариф</label><input id="tfSearch" type="search" value="${E(query || '')}" placeholder="Название или группа"><button type="button" id="tfSave" class="pv-primary"${work.edits.size&&!work.busy&&!work.blocked?'':' disabled'}>Сохранить изменения (${work.edits.size})</button></div>
      <p><span id="tfCount">${rows.filter(r=>(r.name+' '+r.group).toLowerCase().includes(q)).length}</span> из ${data.rows.length} строк. Не больше 50 изменений за сохранение.</p>
      <div class="pv-table-wrap"><table><thead><tr><th>Тарифная номенклатура</th><th>Группа</th><th>Доплата абонемента</th></tr></thead><tbody>${rows.map(row => {
        const edit = work.edits.get(row.row) || row;
        const locked = work.busy||work.blocked||row.effective===false||(row.row<0&&splitTariffs(data)&&(data.view!=='discovery'||work.discovering));
        const choices = [['', 'Не назначено']].concat(data.groups.map(g => [g, g]));
        return `<tr data-tf-search="${E((row.name+' '+edit.group).toLowerCase())}"${(row.name+' '+edit.group).toLowerCase().includes(q)?'':' hidden'}><th scope="row">${E(row.name)}${row.effective===false?'<small>Дубликат: используется первая строка справочника.</small>':row.missing?'<small>Новый тариф из продаж. Назначьте группу.</small>':row.groupError?'<small>Группа не распознана. Выберите действующую группу.</small>':!row.group?'<small>Группа не назначена.</small>':''}</th><td><select aria-label="Группа: ${E(row.name)}" data-tf-row="${row.row}" data-tf-key="group"${locked?' disabled':''}>${options(choices, edit.group)}</select></td><td><select aria-label="Абонемент: ${E(row.name)}" data-tf-row="${row.row}" data-tf-key="addon"${edit.group===data.goldenGroup&&!locked?'':' disabled'}>${options(choices, edit.addon)}</select></td></tr>`;
      }).join('')}</tbody></table></div><p id="tfMessage" role="status">${E(work.notice)}</p></div>`;
    $tool('tfSearch').oninput = e => { const text=e.target.value.toLowerCase(); let count=0;host.querySelectorAll('[data-tf-search]').forEach(row=>{row.hidden=!row.dataset.tfSearch.includes(text);if(!row.hidden)count++;});$tool('tfCount').textContent=String(count); };
    $tool('tfReload').onclick = () => loadTariffs(true);
    if($tool('tfFind'))$tool('tfFind').onclick=findTariffOffers;
    if(restore)$tool(restore)?.focus({preventScroll:true});
    else if(prior){const target=host.querySelector(prior);target?.focus({preventScroll:true});if(caret)target?.setSelectionRange(...caret);}
    host.querySelectorAll('[data-tf-row]').forEach(select => select.onchange = e => {
      if(!tariffLive(work)||select.disabled)return;
      const key=select.dataset.tfKey,row=data.rows.find(r=>r.row===Number(select.dataset.tfRow));
      const next=Object.assign({},work.edits.get(row.row)||row);
      next[key]=select.value;if(next.group!==data.goldenGroup)next.addon='';
      if(next.group===row.group&&next.addon===row.addon)work.edits.delete(row.row);else work.edits.set(row.row,next);
      const focus=e.isTrusted||select.contains(document.activeElement);
      renderTariffs($tool('tfSearch').value);
      if(focus)host.querySelector(`[data-tf-row="${row.row}"][data-tf-key="${key}"]`)?.focus({preventScroll:true});
    });
    $tool('tfSave').onclick=async()=>{
      if(!tariffLive(work)||work.busy||work.blocked||!work.edits.size)return;
      const changes=[...work.edits.values()].map(({row,name,group,addon})=>({row,name,group,addon}));
      if(changes.length>50){$tool('tfMessage').textContent='Сохраните не больше 50 строк за один раз.';return;}
      const req={action:'tariffs_set',token:store.get('token'),revision:data.revision,changes};
      if(splitTariffs(data)){
        if(changes.some(r=>r.row<0)){
          if(data.view!=='discovery')return;
          req.view='discovery';req.catalogRevision=data.catalogRevision;
        }else{req.view='catalog';req.revision=data.catalogRevision;}
      }
      work.busy=true;work.notice='Сохраняем изменения…';
      renderTariffs($tool('tfSearch').value);
      const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),60000);
      try{
        const result=await api(req,{signal:controller.signal});
        if(!tariffLive(work))return;
        if(!result||result.error)throw new Error(result?.error||'network');
        work.busy=false;
        await loadTariffs(true);
        if(tariffOwner()!==work.owner||!tariffLive(tariffState))return;
        const notice=result.ok?'Изменения сохранены.':'Сохранено только '+(result.applied||[]).length+' строк. Справочник перечитан; проверьте результат перед повторным сохранением.';
        tariffState.notice=notice; if($tool('tfMessage'))$tool('tfMessage').textContent=notice;
        if(!DEMO&&result.refreshData){
          // A fresh data read can reset TM tools after the tariff calculation revision changes.
          load(true,true).then(async()=>{
            if(!tm()||tariffOwner()!==work.owner||$tool('m-tariffs')?.hidden||$tool('tfMessage'))return;
            await loadTariffs(true);
            if(tariffOwner()===work.owner&&$tool('tfMessage'))$tool('tfMessage').textContent=notice;
          }).catch(()=>{});
        }
      }catch(e){
        if(!tariffLive(work))return;
        work.busy=false;work.blocked=true;
        work.notice=errText(e.message)+' Сначала обновите справочник, не повторяйте сохранение вслепую.';
        renderTariffs($tool('tfSearch')?.value,'tfReload');
      }finally{clearTimeout(timeout);}
    };
  }
  globalThis.loadPivot = loadPivot;
  globalThis.loadTariffs = loadTariffs;
  globalThis.resetTmTools = function () {
    state = { sequence: state.sequence + 1, source: 'sales', owner: '', scope:'', dataset: null, result: null, config: null };
    tariffState = newTariffState(tariffState.sequence+1);
    ['m-pivot','m-tariffs'].forEach(id=>{const host=$tool(id);if(host)host.innerHTML='';});
  };
})();
