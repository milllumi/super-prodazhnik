const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const baseline = require('./calculation-baseline.json');
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
scripts.forEach((source, i) => new vm.Script(source, { filename: `inline-${i}.js` }));
new vm.Script(fs.readFileSync(path.join(root, 'sw.js'), 'utf8'));

for (const [name, expected] of Object.entries(baseline.functions)) {
  if ((baseline.approvedChanges.client || []).includes(name)) continue;
  const pattern = new RegExp(`^(?:async )?function ${name}\\([^\\n]*(?:\\n(?!^(?:async )?function |^(?:const|let) ).*)*`, 'm');
  const match = html.match(pattern);
  assert.ok(match, `Missing calculation function: ${name}`);
  let guarded = match[0];
  if (name === 'aggregate') {
    // The historical main changed only how the salon scope is passed to aggregate.
    // Verify that adapter exactly, then compare the entire remaining body to the original hash.
    const signature = 'function aggregate(d,selected=SEL){';
    const selection = "const list = selected==='all' ? d.salons : [d.salons[+selected]].filter(Boolean);";
    assert.ok(guarded.startsWith(signature), 'Unexpected aggregate scope adapter');
    assert.equal(guarded.split(selection).length, 2, 'Unexpected aggregate salon scope expression');
    guarded = guarded.replace(signature,'function aggregate(d){').replace(selection,"const list = SEL==='all' ? d.salons : [d.salons[+SEL]].filter(Boolean);");
    testAggregateScope(match[0],guarded);
  }
  assert.equal(hash(guarded), expected, `Calculation changed: ${name}`);
}
// External src-only tags can be inserted before the inline calculators. Keep the
// historical index relative to nonempty inline bodies; fail if markers are ambiguous.
const inlineScripts=scripts.filter(source=>source.trim().length>0);
for (const part of baseline.calculationSegments) {
  const hasMarkers=source=>part.exactFunction?new RegExp(`^function ${part.exactFunction}\\([^]*?^\\}`,'m').test(source):source.includes(part.start)&&source.indexOf(part.end,source.indexOf(part.start)+part.start.length)>source.indexOf(part.start);
  const candidates=inlineScripts.filter(hasMarkers);
  assert.equal(candidates.length,1,'Calculator source markers must identify exactly one body');
  const source=inlineScripts[part.index];
  assert.equal(source,candidates[0],'Historical inline calculator order changed');
  if(part.exactFunction){
    const match=source.match(new RegExp(`^function ${part.exactFunction}\\([^]*?^\\}`,'m'));
    assert.ok(match);assert.equal(hash(match[0]),part.hash,'Calculator arithmetic changed');
  }else{
    const start=source.indexOf(part.start),end=source.indexOf(part.end,start+part.start.length);
    assert.ok(start>=0&&end>start);assert.equal(hash(source.slice(start,end)),part.hash,'Calculator constants or arithmetic changed');
  }
}
const backend = fs.readFileSync(path.join(root, 'Code.gs'), 'utf8'), backendContext = {};
vm.createContext(backendContext); vm.runInContext(backend, backendContext);
// Report every discrepancy and still exercise the unrelated UI and role checks.
const backendFailures = [];
function checkBackend(name, actual, expected) {
  try { assert.equal(actual, expected, 'Unapproved backend calculation changed: ' + name); }
  catch (error) {
    backendFailures.push(name);
    process.exitCode = 1;
    console.error(error.message);
  }
}
for (const [name, expected] of Object.entries(baseline.backendFunctions)) {
  let source=backendContext[name].toString();
  if(name==='importChecks_'){
    // Only strip the explicitly added receipt-audit instrumentation; import arithmetic and guards still match the old exact baseline.
    source=source.replace(`if (!req.force && was > 200 && total < was * 0.5) {
        receiptQualityAuditWrite_('rejected',req,offset,total,0,was);
        return { error: 'too_small', have: was, got: total };
      }
      receiptQualityAuditWrite_('start',req,offset,total,0,was);`, "if (!req.force && was > 200 && total < was * 0.5) return { error: 'too_small', have: was, got: total };   // защита от сбойной выгрузки")
      .replace(`
    SpreadsheetApp.flush();  // фиксировать прогресс только после записи порции
    receiptQualityAuditWrite_('write',req,offset,total,out.length,was);`, '');
  }
  if(name==='sellerData_'){
    // Reverse only the approved opaque avatar metadata projection; the exact ranking/pay body is still pinned.
    source=source.replace(`const meKey = sess.key, avatarKeys = avatarRatingKeys_(access);
  const rating = ranked.map(function (s, i) {
    const key = norm_(s.name);
    const row = { place: i + 1, name: short_(s.name), score: Math.round(turnover_(s)), me: key === meKey };
    if (avatarKeys[key]) row.avatarKey = avatarKeys[key];
    return row;
  });`, `const meKey = sess.key;
  const rating = ranked.map(function (s, i) {
    return { place: i + 1, name: short_(s.name), score: Math.round(turnover_(s)), me: norm_(s.name) === meKey };
  });`)
      .replace('ratingsFor_(sellers, meKey, screenQty_(ss), avatarKeys)','ratingsFor_(sellers, meKey, screenQty_(ss))');
  }
  checkBackend(name,hash(source),expected);
}
checkBackend('SEASON_',backend.match(/^const SEASON_ =.*$/m)?.[0],baseline.seasonLine);
assert.doesNotMatch(html, /id:'signal'|href="(?:signal|cyberpunk)\.css"/);
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
assert.doesNotMatch(sw, /signal\.css|cyberpunk\.css|RobotoCondensed/);
const shell = [...sw.match(/^const SHELL = \[(.*)\];$/m)[1].matchAll(/'([^']+)'/g)].map(([,asset])=>asset);
for (const asset of shell) assert.ok(fs.existsSync(path.join(root, asset.split('?')[0])), 'Missing cached asset: ' + asset);
for (const [, asset] of html.matchAll(/(?:href|src)="((?:button-theme\.css|seller-desktop\.css|report-density\.css|tm-bonus-overview\.css|tm-analytics\.css|chart-copy\.(?:js|css)|chart-theme\.css|chart-daily\.js|theme-forecast\.js|profile-avatars\.(?:js|css))[^"]*)"/g)) assert.ok(shell.includes(asset), 'Versioned UI asset is not cached: ' + asset);
for (const theme of ['classic', 'pixel', 'style', 'comic']) assert.ok(html.includes("id:'" + theme + "'"));

function testAggregateScope(current, legacy) {
  const fc=html.match(/^function fcBase\([^]*?^\}/m)[0];
  const order=html.match(/^const DIR_ORDER = .*;$/m)[0];
  const byDate=html.match(/^const byDate = .*;$/m)[0];
  const make=source=>{const c=vm.createContext({SEL:'all'});vm.runInContext(order+'\n'+byDate+'\n'+fc+'\n'+source,c);return c;};
  const old=make(legacy),now=make(current);
  const dir=(plan,fact,days)=>({key:'phones',label:'Смартфоны',unit:'₽',plan,fact,planDay:plan/30,forecast:null,days});
  const data={daysInMonth:30,daysPassed:2,today:3,salons:[
    {name:'А',dirs:[dir(300,40,[{d:'01.12',v:20},{d:'02.12',v:0},{d:'03.12',v:20}])]},
    {name:'Б',dirs:[dir(600,60,[{d:'01.12',v:30},{d:'02.12',v:30}])]},
    {name:'В',dirs:[dir(0,0,[{d:'01.12',v:0}])]}]};
  const json=x=>JSON.parse(JSON.stringify(x));
  const input=JSON.stringify(data);
  let cases=0;
  for(const today of [3,0])for(const selected of ['all','0','1','2','99']){
    const d={...data,today};old.SEL=selected;
    now.SEL='1';
    assert.deepEqual(json(now.aggregate(d,selected)),json(old.aggregate(d)), 'Explicit salon selection must preserve legacy results');
    assert.equal(now.SEL,'1','Explicit selection must not mutate global filter');
    now.SEL=selected;
    assert.deepEqual(json(now.aggregate(d)),json(old.aggregate(d)), 'Default selection must preserve legacy results');
    assert.equal(now.SEL,selected);
    cases+=2;
  }
  assert.equal(JSON.stringify(data),input,'Aggregation must not mutate input');
  now.SEL='1';
  const all=now.aggregate(data,'all');
  assert.equal(all.dirs[0].fact,100);assert.equal(all.dirs[0].plan,900);assert.equal(all.dirs[0].forecast,1200);
  assert.equal(now.aggregate(data,'2').dirs[0].fact,0);
  assert.equal(now.aggregate(data,'2').dirs[0].fcPct,null);
  assert.equal(now.aggregate(data,'99').list.length,0);
  console.log('PASS',cases,'aggregate scope equivalence cases; zero, missing plan and invalid salon selection preserved');
}

function testThemeMigration() {
  const values = new Map(), store = {get:k=>values.get(k), set:(k,v)=>values.set(k,v)};
  const document = {documentElement:{dataset:{}}}, context = vm.createContext({document, store, localStorage:{getItem:k=>values.get(k)}});
  const boot = scripts.find(source=>source.includes("localStorage.getItem('prefx')"));
  const source = scripts.find(source=>source.includes('const THEME_PRE'));
  const presets = source.slice(source.indexOf('const THEME_PRE'),source.indexOf('/* «Стиль»'));
  const load = source.slice(source.indexOf('const preById'),source.indexOf('function themeApply'));
  vm.runInContext(presets + 'let THEME = {}; const themeKey = () => "theme:test";' + load + 'function themeApply(){}',context);
  for (const [saved, expected] of [['signal','classic'],['classic','classic'],['pixel','pixel'],['style','style'],['comic','comic']]) {
    values.set('prefx',saved);
    values.set('theme:test',JSON.stringify({pre:saved}));
    vm.runInContext(boot,context);
    assert.equal(document.documentElement.dataset.pre,expected);
    assert.equal(vm.runInContext('themeLoad(); THEME.pre;',context),expected);
  }
  values.delete('theme:test'); values.delete('prefx'); values.set('ios16','px');
  vm.runInContext(boot,context);
  assert.equal(document.documentElement.dataset.ios,'px');
  assert.equal(vm.runInContext('themeLoad(); THEME.pre;',context),'pixel');
}
testThemeMigration();

async function testDemoScope() {
  const code = html.match(/function demoApi\(b\)\{[\s\S]*?\n\}/)[0];
  const context = {
    DEMO_TM: () => false,
    ROLE: 'manager',
    DATA: { salons: [{ name: 'Own shop' }] },
    rpShort: value => value,
    DEMO_RPT: { dl: { grid: [['Header 1'], ['Header 2'], ['', 'Own shop', 'own'], ['', 'Other shop', 'other']] } },
    demoManager: () => ({ salons: [] })
  };
  vm.createContext(context);
  vm.runInContext(code, context);
  const report = await context.demoApi({ action: 'tm_report', name: 'dl' });
  assert.equal(report.grid.length, 3);
  assert.equal(report.grid[2][2], 'own');
  const denied = await context.demoApi({ action: 'tm_report', name: 'details' });
  assert.equal(denied.error, 'forbidden');
  context.ROLE = 'seller';
  const seller = await context.demoApi({ action: 'tm_report', name: 'dl' });
  assert.equal(seller.error, 'forbidden');
}

testDemoScope().then(() => {
  console.log('PASS syntax, client calculations, theme assets and demo role scope');
  require('./approved-fixes.cjs');
  assert.deepEqual(backendFailures, [], 'Backend parity failed: ' + backendFailures.join(', '));
  console.log('PASS historical backend functions and seasonality');
}).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
