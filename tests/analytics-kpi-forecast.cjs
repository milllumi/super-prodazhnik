const assert=require('node:assert/strict');
const model=require('../analytics-kpi-forecast.js');
const real=model.metrics(180000,23970,.193);
assert.equal(Math.round(real.ratio),69);
assert.equal(Math.round(real.projected),124197);
assert.deepEqual(model.metrics(180000,null,.193),{fact:null,plan:180000,ratio:null,projected:null});
assert.deepEqual(model.metrics(180000,0,.193),{fact:0,plan:180000,ratio:0,projected:0});
assert.equal(model.metrics(0,2000,.193).ratio,null);
assert.equal(model.metrics(180000,23970,null).ratio,null);
assert.equal(model.metrics(180000,23970,.193).ratio,23970/(180000*.193)*100);
const html=model.render({period:'2026-12',asOf:'07.12.2026',fraction:.193,shops:[{name:'Ильича',plans:{phones:180000},facts:{phones:23970}}]},'Ильича');
assert.match(html,/Ильича/);assert.match(html,/69,0%/);assert.match(html,/124 197/);
assert.match(model.render({period:'2026-12',shops:[],issue:'source_period_mismatch'},-1),/не относится к месяцу/);
assert.equal(model.render(null,-1),'');
console.log('PASS workbook projection math and missing vs zero, exact shapes and copy');

for(const [fact,state,label] of [[99.6,'below','99,6%'],[99.99,'below','&lt;100%'],[100,'ready','100,0%'],[100.4,'ready','100,4%']]){
 const html=model.render({period:'2026-12',fraction:1,shops:[{name:'Тест',plans:{phones:100},facts:{phones:fact}}]},'Тест');
 assert.ok(html.includes('data-state="'+state+'">'+label+'</strong>'));
}
