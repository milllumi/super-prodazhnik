const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '../tm-tools.js'), 'utf8');
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail; });
  return {promise, resolve, reject};
};
function fixture() {
  const nodes = new Map(), storage = new Map([['login', 'test-tm']]);
  const node = id => {
    if (!nodes.has(id)) nodes.set(id, {innerHTML: '', textContent: '', disabled: false, value: '', querySelectorAll: () => []});
    return nodes.get(id);
  };
  const calls = [];
  const c = {
    DATA: {roleTitle: 'ТМ', canLinks: true}, DEMO: false, LAST: 0,
    SuperPivot: require('../pivot-core.js'),
    document: {getElementById: node},
    store: {get: key => storage.get(key), set: (key, value) => storage.set(key, value)},
    api: req => { const task = deferred(); calls.push({req, ...task}); return task.promise; },
  };
  vm.createContext(c);
  vm.runInContext(source, c);
  return {c, node, calls, storage};
}

async function main() {
  let passed = 0;
  const test = async (label, run) => { await run(); passed++; console.log('PASS', label); };
  await test('Pivot exposes loading, network error and a working retry callback', async () => {
    const f = fixture(), task = f.c.loadPivot();
    assert.match(f.node('m-pivot').innerHTML, /Загружаем данные/);
    f.calls[0].reject(new Error('offline')); await task;
    assert.match(f.node('m-pivot').innerHTML, /role="alert"/);
    assert.match(f.node('m-pivot').innerHTML, /Повторить загрузку/);
    assert.equal(typeof f.node('pvRetry').onclick, 'function');
    const retry = f.node('pvRetry').onclick();
    assert.equal(f.calls.length, 2);
    f.calls[1].resolve({error: 'auth'}); await retry;
    assert.match(f.node('m-pivot').innerHTML, /Сессия истекла/);
  });
  await test('Pivot respects a server-side role downgrade', async () => {
    const f = fixture(), task = f.c.loadPivot();
    f.calls[0].resolve({roleTitle: 'РТТ', canLinks: false}); await task;
    assert.match(f.node('m-pivot').innerHTML, /Раздел доступен только ТМ/);
    assert.equal(f.calls.length, 1);
  });
  await test('Tariffs distinguish missing source and allow fresh retry', async () => {
    const f = fixture(), task = f.c.loadTariffs();
    assert.match(f.node('m-tariffs').innerHTML, /Загружаем справочник/);
    f.calls[0].resolve({error: 'missing_tariffs'}); await task;
    assert.match(f.node('m-tariffs').innerHTML, /отсутствует лист/);
    const retry = f.node('tfRetry').onclick();
    assert.equal(f.calls[1].req.fresh, true);
    f.calls[1].reject(new Error('offline')); await retry;
    assert.match(f.node('m-tariffs').innerHTML, /Повторите попытку/);
  });
  await test('A later request wins over an older rejected request', async () => {
    for (const [loader, id] of [['loadPivot', 'm-pivot'], ['loadTariffs', 'm-tariffs']]) {
      const f = fixture(), first = f.c[loader](), second = f.c[loader](true);
      f.calls[1].resolve({error: 'auth'}); await second;
      const latest = f.node(id).innerHTML;
      f.calls[0].reject(new Error('offline')); await first;
      assert.equal(f.node(id).innerHTML, latest);
    }
  });
  await test('Ordinary tariff reload coalesces while a request is pending', async () => {
    const f=fixture(), first=f.c.loadTariffs(), second=f.c.loadTariffs();
    assert.equal(f.calls.length,1);
    f.calls[0].resolve({error:'auth'});await Promise.all([first,second]);
    assert.match(f.node('m-tariffs').innerHTML,/Сессия истекла/);
  });
  await test('A pending response cannot refill panels after logout reset', async () => {
    for (const [loader, id] of [['loadPivot', 'm-pivot'], ['loadTariffs', 'm-tariffs']]) {
      const f = fixture(), task = f.c[loader]();
      f.c.resetTmTools();
      f.calls[0].resolve({error: 'auth'}); await task;
      assert.equal(f.node(id).innerHTML, '');
    }
  });
  await test('Changing login ignores an old network error', async () => {
    for (const [loader, id] of [['loadPivot', 'm-pivot'], ['loadTariffs', 'm-tariffs']]) {
      const f = fixture(), task = f.c[loader]();
      f.storage.set('login', 'another-login');
      f.node(id).innerHTML = 'new session';
      f.calls[0].reject(new Error('offline')); await task;
      assert.equal(f.node(id).innerHTML, 'new session');
    }
  });
  console.log(`Completed ${passed} asynchronous loading/error/session state tests.`);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
