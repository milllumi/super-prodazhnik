const assert=require('node:assert/strict');
const P=require('../pivot-core.js');
const raw=[
  {d:'26.12.2025',tt:'Салон А',fio:'Первый',scen:'Продажа',s:40,source:'official'},
  {d:'28.12.2026',tt:'Салон А',fio:'Первый',scen:'Продажа',s:90,source:'manual'},
  {d:'01.01.2027',tt:'Салон А',fio:'',scen:'Продажа',s:80,source:'manual'},
  {d:'14.12.2026',tt:'Салон Б',fio:'Второй',scen:'Продажа',s:60,source:'manual'}
];
const data=P.vmr(raw);
assert.equal(data.records[1].week,'2026-W53');
assert.equal(data.records[2].week,'2026-W53');
const build=filters=>P.build(data,{row:'source',row2:'employee',metric:'score',op:'avg',filters});
assert.equal(build({}).count,4);
assert.equal(build({extra:{source:'Ручной замер',week:'2026-W53',salon:'Салон А'}}).total,85);
assert.equal(build({from:'2026-12-01',to:'2026-12-31',extra:{salon:'Салон А',source:'Ручной замер'}}).total,90);
assert.ok(build({extra:{week:'2026-W53'}}).rows.some(([,fields])=>fields.includes('(не указано)')));
assert.throws(()=>build({extra:{undefinedField:'wrong'}}),/поле фильтра/);
console.log('PASS pivot manual+official scores, concurrent date/salon/week/source filters and ISO year boundary');
