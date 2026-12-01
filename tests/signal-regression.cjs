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
  assert.equal(hash(match[0]), expected, `Calculation changed: ${name}`);
}
for (const part of baseline.calculationSegments) {
  const source=scripts[part.index];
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
for (const [name, expected] of Object.entries(baseline.backendFunctions)) assert.equal(hash(backendContext[name].toString()), expected, `Unapproved backend calculation changed: ${name}`);
assert.equal(backend.match(/^const SEASON_ =.*$/m)[0], baseline.seasonLine, 'Seasonality method changed without approval');
assert.ok(html.includes("id:'signal'"));
assert.ok(html.includes('href="signal.css"'));
assert.ok(fs.readFileSync(path.join(root, 'sw.js'), 'utf8').includes("'signal.css'"));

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
  console.log('PASS: syntax, unchanged calculation functions and both calculators, 17 unapproved backend bodies preserved, theme assets and demo role scope.');
  require('./approved-fixes.cjs');
}).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
