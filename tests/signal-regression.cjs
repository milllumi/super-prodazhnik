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
  const pattern = new RegExp(`^(?:async )?function ${name}\\([^\\n]*(?:\\n(?!^(?:async )?function |^(?:const|let) ).*)*`, 'm');
  const match = html.match(pattern);
  assert.ok(match, `Missing calculation function: ${name}`);
  assert.equal(hash(match[0]), expected, `Calculation changed: ${name}`);
}
for (const [index, expected] of Object.entries(baseline.calculators)) {
  assert.equal(hash(scripts[Number(index)]), expected, `Calculator changed: ${index}`);
}
assert.equal(hash(fs.readFileSync(path.join(root, 'Code.gs'))), baseline.backend, 'Backend changed');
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
  console.log('PASS: JavaScript syntax, eight calculation functions, both calculators, backend integrity, theme assets and demo role scope.');
}).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
