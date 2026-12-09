const assert=require('node:assert/strict');
const p=require('../pivot-core');
const d=p.sales({salons:[{name:'Тест',dirs:[{key:'phones',label:'Телефоны',days:[{d:'01.12.2026',v:''},{d:'02.12.2026',v:' '},{d:'03.12.2026',v:0},{d:'04.12.2026',v:100},{d:'05.12.2026',v:false}]}]}]});
assert.equal(d.records.length,2);
assert.equal(p.build(d,{metric:'money',op:'avg',row:'salon'}).total,50);
const e=p.employees([{name:'Тест',f:{phones:'',sim:0}}],'2026-12');assert.equal(e.records.length,1);
const v=p.vmr([{s:''},{s:0},{s:100}]);assert.equal(p.build(v,{metric:'score',op:'avg',row:'salon'}).total,50);
console.log('PASS missing vs zero');
