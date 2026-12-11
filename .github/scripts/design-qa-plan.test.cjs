'use strict';
const assert=require('node:assert/strict');
const {plan,inventory,estimate,tracked,SHARDS,historical}=require('./design-qa-plan.cjs');
let count=0;
function test(name,fn){fn();count++;console.log('PASS',name);}
const fixture=Array.from({length:137},(_,i)=>`tests/${i%4?'suite':'new-browser'}-${i}.cjs`);
test('historical sample has 125 suites',()=>assert.equal(historical.size,125));
test('every suite exactly once',()=>{const p=plan(fixture);assert.deepEqual(p.rows.map(r=>r.file).sort(),[...fixture].sort());});
test('only two established exclusions',()=>assert.deepEqual(inventory([...fixture,'tests/release-notice-preflight.cjs','tests/design-transfer-visual.cjs']),[...fixture].sort()));
test('deterministic irrespective of input order',()=>assert.deepEqual(plan(fixture),plan([...fixture].reverse())));
test('all 16 shards remain available',()=>assert.equal(new Set(plan(fixture).rows.map(r=>r.shard)).size,SHARDS));
test('empty and duplicate inventory rejected',()=>{assert.throws(()=>plan([]));assert.throws(()=>plan([fixture[0],fixture[0]]));});
test('invalid path rejected',()=>assert.throws(()=>plan(['tests/invalid\tname.cjs'])));
test('new long suites receive conservative weight',()=>assert.equal(estimate('tests/new-component-browser.cjs'),180));
test('early failures receive conservative floor',()=>assert.equal(estimate('tests/local-browser.cjs'),30));
test('weights sum without dropping any work',()=>{const p=plan(fixture);assert.equal(p.loads.reduce((a,b)=>a+b),fixture.reduce((a,b)=>a+estimate(b),0));});
test('tracked checkout inventory matches plan exactly',()=>{const files=tracked(),p=plan(files);assert.deepEqual(p.rows.map(r=>r.file).sort(),inventory(files));});
console.log('TOTAL',count);
