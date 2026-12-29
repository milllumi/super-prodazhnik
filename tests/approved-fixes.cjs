const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const P = require('../pivot-core.js');
const Charts = require('../chart-theme.js');
const root = path.resolve(__dirname, '..');
const backend = fs.readFileSync(path.join(root, 'Code.gs'), 'utf8');
const frontend = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('PASS', name); };
class November extends Date { constructor(...args) { super(...(args.length ? args : ['2026-11-30T12:00:00Z'])); } }
function context() {
  const props = new Map(), memory = new Map();
  const c = { console, Date: November, PropertiesService: { getScriptProperties: () => ({ getProperty: key => props.get(key) || '', setProperty: (key, value) => props.set(key, value) }) },
    Utilities: { DigestAlgorithm: { SHA_256: 'sha256' }, computeDigest: (_algo, text) => [...crypto.createHash('sha256').update(text).digest()], formatDate: (_date, _tz, format) => format === 'dd.MM.yyyy' ? '30.11.2026' : '12:00:00' },
    CacheService: { getScriptCache: () => ({ get: key => memory.get(key) || null, put: (key, value) => memory.set(key, value), remove: key => memory.delete(key) }) } };
  vm.createContext(c); vm.runInContext(backend, c);
  c.cached_ = (_key, _ttl, fn) => fn(); c._props = props; c._memory = memory;
  return c;
}
const receipt = extra => Object.assign({ g: 'Телефоны и планшеты', n: 'Смартфон пример', tm: 'Миллер', s: 'Салон A', e: 'Продавец', d: '02.11.2026', q: 1, k: 10000, c: 'TEST', h: 12, mi: 0, p: 'Карта' }, extra);
function frontFunction(name) {
  const result = frontend.match(new RegExp(`^(?:async )?function ${name}\\([^]*?^}`, 'm'));
  assert.ok(result, name); return result[0];
}
function sheet(name, grid) {
  return { getName: () => name, getLastRow: () => grid.length, getLastColumn: () => Math.max(0, ...grid.map(r => r.length)),
    getDataRange: () => ({ getDisplayValues: () => grid.map(r => r.slice()) }),
    getRange: (r, c, n, w) => ({
      getDisplayValues: () => grid.slice(r - 1, r - 1 + n).map(row => Array.from({ length: w }, (_, i) => row[c - 1 + i] ?? '')),
      setValues: values => values.forEach((row, i) => row.forEach((value, j) => { (grid[r - 1 + i] ||= [])[c - 1 + j] = value; }))
    }) };
}
test('C02: all 5001 receipts reach client aggregates', () => {
  const c = context(), result = c.attachModel_(Array.from({ length: 5001 }, (_, i) => receipt({ c: 'T-' + i })));
  assert.equal(result.checks.length, 5001); assert.equal(result.tot.n, 5001); assert.equal(result.checksComplete, true);
  const f = {}; vm.createContext(f); vm.runInContext(frontFunction('attBuild'), f);
  assert.equal(f.attBuild(result.checks).tot.n, 5001);
});
test('C03: price band uses phone unit average on server and client', () => {
  const c = context(), result = c.attachModel_([receipt({ q: 2, k: 12000 })]);
  assert.equal(result.band[0].k, '4–10 тыс.');
  const f = {}; vm.createContext(f); vm.runInContext(frontFunction('attBuild'), f);
  assert.equal(f.attBuild(result.checks).band[0].k, '4–10 тыс.');
});
test('C04: distinct receipt counts, unchanged line sums, mixed receipt residual', () => {
  const c = context(), result = c.salesAgg_({ rows: [receipt({ g: 'нет' }), receipt({ g: 'нет', n: 'Кабель', k: 500 })], excl: {} });
  assert.equal(result.noGroup.n, 1); assert.equal(result.noGroup.lines, 2); assert.equal(result.noGroup.sum, 10500);
  assert.equal(result.noGroup.fixN, 1); assert.equal(result.noGroup.unfixedN, 1);
  const dates = c.salesAgg_({ rows: [receipt({ g: 'нет' }), receipt({ g: 'нет', d: '03.11.2026' })], excl: {} });
  assert.equal(dates.noGroup.n, 2);
  const missing = c.salesAgg_({ rows: [receipt({ g: 'нет', c: '' }), receipt({ g: 'нет', c: '' })], excl: {} });
  assert.equal(missing.noGroup.n, 2);
});
test('C09: network total identified by name, not row position', () => {
  const c = context(), dirs = vm.runInContext('SUMMARY_DIRS_', c), make = name => ({ name, dirs: Object.fromEntries(dirs.map(d => [d[0], { planDay: 100 }])) });
  c.summaryRows_ = () => ({ days: 4, rows: [make('Салон B'), make('Миллер'), make('Салон A')] });
  c.salesModel_ = () => ({ month: 11, year: 2026, cards: { phones: { 'Салон A': { 30: 10 }, 'Салон B': { 30: 20 } } } });
  c.ratesBook_ = () => ({ tariffs: {} }); c.salesRows_ = () => ({ rows: [] });
  const grid = c.factGrid_({ getSpreadsheetTimeZone: () => 'Europe/Moscow' }), col = 2 + dirs.findIndex(d => d[0] === 'phones') * 3;
  assert.equal(Number(grid[4][col]), 20); assert.equal(Number(grid[5][col]), 30); assert.equal(Number(grid[6][col]), 10);
});
test('B01: current role and assignments change cache identity; legacy TM payload never reused', () => {
  const c = context(), cache = new Map([['u:user', { role: 'manager', roleTitle: 'ТМ', salons: ['old network'] }]]);
  let user = { key: 'user', manager: false, roleTitle: 'ПТТ' }, shops = ['A'];
  c._memory.set('t:test', JSON.stringify({ key: 'user' })); c._memory.set('vis:user', '1');
  c.ss_ = () => ({}); c.readAccessRaw_ = () => [user]; c.readAccess_ = () => [{ key: 'user', manager: true, roleTitle: 'ТМ' }];
  c.kpiShops_ = () => ({ user: shops }); c.maintain_ = () => {}; c.leaders_ = c.leadersLive_ = () => ({});
  c.sellerData_ = () => ({ role: 'seller', canLinks: false });
  c.managerData_ = () => ({ role: 'manager', roleTitle: user.roleTitle, canLinks: user.roleTitle === 'ТМ', salons: shops.slice() });
  c.cached_ = (key, _ttl, fn) => { if (!cache.has(key)) cache.set(key, fn()); return cache.get(key); };
  assert.equal(c.data_({ token: 'test' }).role, 'seller');
  assert.equal(c.sessionUser_({}, 'test').roleTitle, 'ПТТ');
  user = { key: 'user', manager: true, roleTitle: 'ТМ' };
  assert.equal(c.data_({ token: 'test' }).canLinks, true);
  shops = ['B'];
  assert.equal(c.data_({ token: 'test' }).salons[0], 'B');
  user = { key: 'user', manager: false, roleTitle: 'ПТТ' };
  assert.equal(c.data_({ token: 'test' }).canLinks, false);
  assert.ok([...cache.keys()].some(k => k.startsWith('u:scope2:')));
});
test('B01: authorized assignments bypass six-hour mapping cache', () => {
  const c = context(); c._memory.set('kpiShops2', JSON.stringify({ user: ['old'] })); c.kpiBook_ = () => null;
  vm.runInContext('AUTH_LIVE_=true; AUTH_SHOPS_=null;', c);
  assert.equal(Object.keys(c.kpiShops_({}, [])).length, 0);
});
test('C08: configured golden tariff adds existing addon rate once', () => {
  const c = context(), gold = vm.runInContext('GOLD_', c);
  c.catFor_ = () => 'A';
  const rates = {}; rates[gold.toLowerCase()] = { A: 100 }; rates['абонемент'] = { A: 20 };
  const value = c.rowBonus_(receipt({ g: 'Сим-карты', n: 'Тариф' }), { excl: 0 }, { rates, tariffs: { тариф: { grp: gold, abon: 'Абонемент' } } });
  assert.ok(Math.abs(value - 108) < 1e-8);
});
test('Tariff editing: TM-only, conflict and validation block writes', () => {
  const c = context(); c.ss_ = () => ({}); c.sessionUser_ = () => ({ roleTitle: 'РТТ' });
  assert.equal(c.tariffsGet_({}).error, 'forbidden'); assert.equal(c.tariffsSet_({ changes: [{}] }).error, 'forbidden');
  const gold = vm.runInContext('GOLD_', c), grid = [['Тариф', 'Группа', 'Абонемент'], ['Тариф A', 'Базовые ТП', ''], ['Тариф B', gold, '']];
  const rates = [['Категория', 'A', 'B', 'C'], [], ['Базовые ТП', '100', '90', '80'], [gold, '100', '90', '80'], ['Абонемент', '20', '20', '20']];
  const tariffs = sheet('Разбивка по тарифам', grid), rateSheet = sheet('Надстройка', rates);
  c.sheetByName_ = (_ss, name) => name === 'Разбивка по тарифам' ? tariffs : rateSheet;
  c.sessionUser_ = () => ({ roleTitle: 'ТМ' }); c.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
  const dropped = new Set(); c.cacheDrop_ = key => dropped.add(key);
  const before = c.tariffsGet_({});
  assert.equal(c.tariffsSet_({ revision: 'stale', changes: [{ row: 2 }] }).error, 'conflict');
  assert.equal(grid[1][1], 'Базовые ТП');
  assert.equal(c.tariffsSet_({ revision: before.revision, changes: [{ row: 2, name: 'Тариф A', group: 'Unknown', addon: '' }] }).error, 'unknown_group');
  const result = c.tariffsSet_({ revision: before.revision, changes: [{ row: 2, name: 'Тариф A', group: gold, addon: 'Абонемент' }] });
  assert.equal(result.ok, true); assert.equal(grid[1][1], gold); assert.equal(grid[1][2], 'Абонемент'); assert.equal(grid[2][1], gold);
  assert.ok(c._props.get('TARIFFS_REV'));
  assert.ok(dropped.has('sales:simgrid'));
});
test('Tariffs include all SIM names from sales, retain erroneous groups and append only after manual save', () => {
  const c = context(), grid = [['Тариф', 'Группа', 'Абонемент'], ['Из справочника', '#N/A', '']];
  const tariffs = sheet('Разбивка по тарифам', grid);
  const rawGrid = [['Группа', 'Номенклатура'], ['Сим-карты', 'Новый тариф'], ['Сим-карты', 'новый тариф'], ['Услуги', 'Не тариф']];
  const raw = sheet('Группа товаров', rawGrid);
  const rates = sheet('Надстройка', [['Категория', 'A', 'B', 'C'], [], ['Базовые ТП', 100, 90, 80]]);
  c.ss_ = () => ({});
  c.sheetByName_ = (_ss, name) => ({'Разбивка по тарифам': tariffs, 'Группа товаров': raw, 'Надстройка': rates}[name]);
  c.sessionUser_ = () => ({roleTitle: 'ТМ'});
  c.LockService = {getScriptLock: () => ({waitLock() {}, releaseLock() {}})};
  const before = c.tariffsGet_({});
  assert.equal(before.rows.length, 2);
  assert.equal(before.rows[0].group, '#N/A');
  assert.equal(before.rows[0].groupError, true);
  const added = before.rows.find(r => r.missing);
  assert.equal(added.name, 'Новый тариф');
  assert.equal(added.group, '');
  assert.equal(grid.length, 2, 'Read-only catalogue discovery must not write');
  const result = c.tariffsSet_({revision: before.revision, changes: [{row: added.row, name: added.name, group: 'Базовые ТП', addon: ''}]});
  assert.equal(result.ok, true);
  assert.deepEqual(grid[2], ['Новый тариф', 'Базовые ТП', '']);
  const after = c.tariffsGet_({});
  assert.equal(after.rows.length, 2);
  assert.equal(after.rows.filter(r => r.missing).length, 0);
  assert.equal(rawGrid.length, 4);
});
test('Tariffs keep the catalogue available when reading sales fails', () => {
  const c = context(), tariffs = sheet('Разбивка по тарифам', [['Тариф', 'Группа'], ['Тариф A', '']]);
  c.ss_ = () => ({});
  c.sessionUser_ = () => ({roleTitle: 'ТМ'});
  c.sheetByName_ = (_ss, name) => {
    if (name === 'Разбивка по тарифам') return tariffs;
    if (name === 'Группа товаров') throw new Error('unavailable');
    return null;
  };
  const result = c.tariffsGet_({});
  assert.equal(result.rows.length, 1);
  assert.equal(result.diagnostics[0], 'sales_tariffs_unavailable');
});
test('VMR: invalid first external sheet cannot hide valid source or fallback', () => {
  const c = context(), bad = sheet('Лист1', [['Служебное поле']]), source = sheet('Проверки', [[' Торговая точка ', 'Итоговая оценка (%)', 'ФИО'], ['A', '80%', 'Человек']]);
  const main = sheet('отчет по вмр ММБ', [['ТТ', 'Оценка'], ['B', '90%']]);
  c.SpreadsheetApp = { openById: () => ({ getSheets: () => [bad, source] }) };
  c.sheetByName_ = () => main;
  const book = { getSheets: () => [main] };
  assert.equal(c.vmrReport_(book).source, 'external');
  c.SpreadsheetApp.openById = () => ({ getSheets: () => [bad] });
  const fallback = c.vmrReport_(book);
  assert.equal(fallback.source, 'main'); assert.equal(fallback.fallback, true); assert.equal(fallback.grid[0][0], 'ТТ');
  c.sheetByName_ = () => bad;
  assert.equal(c.vmrReport_({ getSheets: () => [bad] }).error, 'vmr_source');
});
test('VMR frontend: aliases, BOM and whitespace preserve score and employee', () => {
  const c = { VMR_CR: [['1']], VMR_H: [] }; vm.createContext(c);
  vm.runInContext(frontend.match(/^const vmrNum =.*$/m)[0] + '\n' + frontend.match(/^const vmrUrl =.*$/m)[0], c);
  vm.runInContext(frontFunction('vmrHeaderInfo') + '\n' + frontFunction('vmrParse'), c);
  const result = c.vmrParse([['\uFEFFторговая   точка', 'Итоговая оценка (%)', 'ФИО', 'Дата'], ['A', '80,5%', 'Человек', '02.11.2026']]);
  assert.equal(result.length, 1); assert.equal(result[0].s, 80.5); assert.equal(result[0].fio, 'Человек');
});
test('Pivot: rubles and SIM separated; returned negatives and zeros preserved', () => {
  const data = P.sales({ salons: [{ name: 'A', dirs: [
    { key: 'phones', label: 'Телефоны', days: [{ d: '01.11.2026', v: 100 }, { d: '02.11.2026', v: -10 }] },
    { key: 'sim', label: 'SIM', days: [{ d: '01.11.2026', v: 2 }] }
  ] }] });
  assert.equal(P.build(data, { row: 'salon', col: 'direction', metric: 'money', op: 'sum' }).total, 90);
  assert.equal(P.build(data, { row: 'salon', metric: 'sim', op: 'sum' }).total, 2);
});
test('Pivot: total VMR average weighted by original records', () => {
  const data = P.vmr([{ tt: 'A', s: 100 }, { tt: 'B', s: 0 }, { tt: 'B', s: 0 }, { tt: 'B', s: 0 }]);
  const result = P.build(data, { row: 'salon', metric: 'score', op: 'avg' });
  assert.equal(result.total, 25);
  assert.throws(() => P.build(data, { row: 'salon', metric: 'score', op: 'sum' }));
});
test('Pivot: unique employees do not multiply across directions', () => {
  const data = P.employees([{ name: 'Человек', tt: 'A', f: { phones: 100, acc: 10, sim: 2 } }], 'Ноябрь');
  assert.equal(P.build(data, { row: 'salon', metric: 'workers', op: 'distinct' }).total, 1);
});
test('Pivot: dates, empty result and unsafe dimensions validated', () => {
  assert.equal(P.isoDate('31.02.2026'), ''); assert.equal(P.isoDate('29.02.2024'), '2024-02-29');
  const data = P.vmr([{ tt: '__proto__', s: 80, d: '02.11.2026' }]);
  assert.equal(P.build(data, { row: 'salon', metric: 'checks', op: 'count' }).count, 1);
  assert.equal(P.build(data, { row: 'salon', metric: 'checks', op: 'count', filters: { from: '2026-12-01' } }).total, 0);
  assert.throws(() => P.build(data, { row: 'salon', col: 'salon', metric: 'checks', op: 'count' }));
  assert.throws(() => P.build(data, { row: 'unknown', metric: 'checks', op: 'count' }));
});
test('CSV export neutralizes formula-like labels, not negative numeric facts', () => {
  const csv = P.csv([['=HYPERLINK("x")', -10]]);
  assert.ok(csv.includes("'=HYPERLINK")); assert.ok(csv.includes('"-10"'));
  assert.ok(P.tsv([['=HYPERLINK("x")',-10]]).startsWith("'=HYPERLINK"));assert.ok(P.tsv([['a',-10]]).endsWith('\t-10'));
});
test('TM tools refuse non-TM before fetching and clear previous tool DOM on reset', () => {
  const hosts = { 'm-pivot': { innerHTML: 'old', replaceChildren() { this.innerHTML = ''; } }, 'm-tariffs': { innerHTML: 'old' } };
  const handlers = new Map(), storage = {};
  let requests = 0;
  const c = { SuperPivot: P, DATA: { roleTitle: 'РТТ', canLinks: false }, store: { get: () => 'manager' },
    localStorage: storage, window: { addEventListener(type, fn) { assert.equal(typeof fn, 'function'); assert.ok(!handlers.has(type)); handlers.set(type, fn); } },
    document: { getElementById: id => hosts[id] || null }, api: () => { requests++; return Promise.resolve({}); } };
  vm.createContext(c); vm.runInContext(fs.readFileSync(path.join(root, 'tm-tools.js'), 'utf8'), c);
  c.loadPivot(); c.loadTariffs();
  assert.equal(requests, 0); assert.ok(hosts['m-pivot'].innerHTML.includes('только ТМ'));
  assert.ok(hosts['m-tariffs'].innerHTML.includes('только ТМ'));
  const storageChanged = handlers.get('storage');
  assert.equal(typeof storageChanged, 'function');
  const el = hosts['m-pivot']; el.innerHTML = 'previous scope';
  storageChanged({ storageArea: storage, key: 'theme', oldValue: 'a', newValue: 'b' }); assert.equal(el.innerHTML, 'previous scope');
  storageChanged({ storageArea: {}, key: 'login', oldValue: 'a', newValue: 'b' }); assert.equal(el.innerHTML, 'previous scope');
  storageChanged({ storageArea: storage, key: 'login', oldValue: 'a', newValue: 'a' }); assert.equal(el.innerHTML, 'previous scope');
  storageChanged({ storageArea: storage, key: 'login', oldValue: 'a', newValue: 'b' }); assert.match(el.innerHTML, /Сеанс изменился/); assert.doesNotMatch(el.innerHTML, /previous scope/);
  assert.equal(requests, 0);
  c.resetTmTools(); assert.equal(hosts['m-pivot'].innerHTML, ''); assert.equal(hosts['m-tariffs'].innerHTML, '');
});
test('VMR SVG instances have distinct gradient IDs and matching references', () => {
  const c = {window: {innerWidth: 1000}, REV_LOW: 80, fmt: value => value, MN_RU: []};
  vm.createContext(c);
  const quality = frontend.slice(frontend.indexOf('const vmrHasScore ='),frontend.indexOf('const vmrTT ='));
  const esc = frontend.match(/^const esc = .*$/m), tipA = frontend.match(/^const tipA = .*$/m);
  assert.ok(esc, 'frontend esc helper'); assert.ok(tipA, 'frontend tipA helper');
  vm.runInContext(esc[0]+'\n'+tipA[0]+'\n'+quality+'let vmrChartSerial = 0;\n' + frontFunction('vmrLine'), c);
  const points = [{m: 1, avg: 80, n: 1}, {m: 2, avg: 90, n: 2}];
  const first = c.vmrLine(points), second = c.vmrLine(points);
  const id = svg => svg.match(/linearGradient id="([^"]+)"/)[1];
  assert.notEqual(id(first), id(second));
  assert.match(first,/порог 80%/); assert.doesNotMatch(first,/85%/);
  assert.ok(first.includes(`url(#${id(first)})`));
  assert.ok(second.includes(`url(#${id(second)})`));
  assert.equal((first.match(/class="rp-hit"/g)||[]).length, 2);
  assert.ok(first.includes('Средняя оценка: 80%&#10;Проверок: 1'));
});
test('Chart presentation changes do not mutate data, limits or callbacks', () => {
  const colors={'--text':'#f2dce0','--muted':'#c49fa9','--line':'#8d3949','--card':'#190e17','--blue':'#ff6375'};
  const theme=Charts.palette(key=>colors[key]||'',{pre:'comic',font:'ComicUI',fontSize:18});
  const callback=v=>v+'%';
  const cfg={type:'line',data:{labels:['A','B'],datasets:[{data:[100,80],backgroundColor:'#0a84ff'}]},options:{plugins:{legend:false},scales:{y:{min:0,max:120,ticks:{callback}}}}};
  const values=JSON.stringify(cfg.data.datasets[0].data);
  Charts.styleConfig(cfg,theme);
  assert.equal(JSON.stringify(cfg.data.datasets[0].data),values);assert.equal(cfg.options.scales.y.max,120);assert.equal(cfg.options.scales.y.ticks.callback,callback);
  assert.equal(cfg.options.plugins.legend,false);assert.equal(cfg.data.datasets[0].tension,0);assert.equal(cfg.data.datasets[0].borderRadius,0);assert.equal(cfg.options.font.family,'ComicUI');
});
test('Chart tokens follow each theme, including action contrast and category recoloring', () => {
  const themes=['classic','pixel','style','comic'];
  for(const pre of themes){
    const theme=Charts.palette(key=>({'--blue':'#234567','--text':'#ffffff','--card':'#111111'}[key]||''),{pre,font:'ThemeFont'});
    assert.equal(theme.sal,'#234567');assert.equal(theme.font,'ThemeFont');
    assert.equal(theme.radius===0,pre==='comic');
  }
  const cfg={data:{datasets:[{data:[1,2],backgroundColor:['#112233','#abcdef']}]}};
  Charts.remapConfig(cfg,{sal:'#112233'},{sal:'#ff6375'});
  assert.equal(cfg.data.datasets[0].backgroundColor[0],'#ff6375');assert.equal(cfg.data.datasets[0].data[0],1);
  assert.equal(Charts.onColor('#fcee0a'),'#000000');assert.equal(Charts.onColor('#111111'),'#ffffff');
});
for (const name of ['pivot-core.js', 'tm-tools.js']) new vm.Script(fs.readFileSync(path.join(root, name), 'utf8'));
new vm.Script(backend);
for (const [i, match] of [...frontend.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].entries()) new vm.Script(match[1], { filename: 'inline-' + i });
console.log(`Completed ${passed} approved-fix and feature tests.`);
