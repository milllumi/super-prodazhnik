'use strict';
const assert=require('node:assert/strict');
const {source,scope,project}=require('./month-source.cjs');
const Builder=require('../audit-spec/management-source-b1d.cjs');
let n=0;
function eq(a,b){assert.deepStrictEqual(a,b);n++}
const read=(a=source(),b=structuredClone(a))=>project(a,b,scope(),scope(),scope());
const first=read();
eq(first.shops.map(x=>x.shop.code),['201','202','203']);
eq(first.asOf,'04.12.2026');
eq(first.productionReady,false);
eq(first.sourceComplete,false);
eq(first.payrollConfirmed,false);
for(const [i,id] of ['phones','acc','serv','sim','ins'].entries()){
  const [zero,negative,unknown]=first.shops.map(s=>s.directions[id]);
  eq(zero.observedSubtotal,0);eq(zero.observedDays,1);eq(zero.monthly,0);
  eq(negative.observedSubtotal,-(i+1));eq(negative.monthly,100*(i+1));
  eq(unknown.observedSubtotal,null);eq(unknown.observedDays,0);
  eq(unknown.monthly,null);eq(unknown.planState,'conflict');
  eq(negative.days.map(x=>x.value),[-(i+1),null,null,null]);
}
for(const mutate of [
  x=>x.mapping[1].code='201',x=>x.mapping[0].code='999',
  x=>x.mapping[0].brand='мтс',x=>x.mapping[0].name='Демо ТМ Другой',
  x=>x.mapping.pop(),x=>x.packet.plan.pop(),x=>x.packet.plan.push(x.packet.plan[2]),
  x=>x.packet.plan[2][4]='Демо ТМ А',x=>x.packet.plan[3][2]='блн',
  x=>x.packet.plan[2][1]='Другой',x=>x.packet.goals[7][0]='Лишний',
  x=>x.packet.goals[6][0]='Демо ТМ Б',x=>x.packet.goals[0][0]='04.11.2026',
  x=>x.packet.sales[1][7]='05.12.2026',x=>x.packet.sales[1][3]='Другой',
  x=>x.packet.sales[1][4]='Демо ТМ Другой',x=>x.packet.sales[2][10]='#REF!',
  x=>x.packet.pivot[3][4]='Демо ТМ А',x=>x.packet.pivot[4][2]='05.12.2026',
  x=>x.packet.conversion[2][0]='01.12.2026',x=>x.packet.conversion.pop(),
  x=>x.packet.sim[0][0]='',x=>x.packet.plan[1][8]=-1,x=>x.packet.plan[0][8]=''
]){
  const data=source();mutate(data);eq(read(data),null);
}
for(const change of [
  x=>x.packet.revisions.main='changed',x=>x.packet.revisions.mapping='changed',
  x=>x.packet.sales[1][6]='different receipt',
  x=>{x.packet.sales[1][10]+=10;x.packet.sales[2][10]-=10},
  x=>x.packet.pivot[4][3]=0,x=>x.packet.goals[4][1]=20
]){
  const second=source();change(second);eq(read(source(),second),null);
}
for(const index of [0,1,2]){
  const states=[scope(),scope(),scope()];
  states[index].shops[0].code='999';
  eq(project(source(),source(),...states),null);
}
// Orphan pivot values with no shop header or no date must not disappear.
for(const mutate of [
 p=>{p.pivot[4][8]=42},
 p=>{p.pivot[5][3]=0},
 p=>{p.pivot[3][3]='';p.pivot[4][3]=0},
 p=>{p.pivot[3][3]='Итого';p.pivot[4][3]=123},
 p=>{p.sales[1][4]='Демо ТМ А '},
 p=>{p.goals[4][0]='Демо ТМ А '}
]){
 const bad=source();mutate(bad.packet);eq(read(bad)===null,true);
}
const sample=source();
sample.packet.plan[1][8]='';
eq(read(sample).shops[0].directions.phones.planState,'unconfirmed');
const ignored=source();
ignored.packet.sales.push(['Сим-карты','SIM Исключение','',scope().actor,'Демо ТМ А','Демо','extra','01.12.2026','',99,0]);
eq(read(ignored).shops[0].directions.sim.observedSubtotal,0);
const adjacent=source();
adjacent.packet.pivot[4][3]=0;adjacent.packet.pivot[4][4]=500;
const rows=read(adjacent).shops.map(x=>x.directions.phones);
eq(rows[0].days[0].comparison,'matched');
eq(rows[1].days[0].comparison,'different');
eq(rows[1].fact,null);
eq(rows[1].observedSubtotal,-1);
eq(JSON.stringify(rows).includes('500'),false);
eq(Builder.headers().plan.length,14);
console.log('PASS '+n+' synthetic monthly source assertions');

// Exercise the unmodified eleven-shop contract independently. A smaller source
// must never pass its default builder, even when accepted by the staging adapter.
const vm=require('node:vm'),fs=require('node:fs');
const core=vm.createContext({});
vm.runInContext(fs.readFileSync(require.resolve('../Code.gs'),'utf8'),core);
const {projection}=require('../audit-spec/management-snapshot-b1c.cjs');
const full=Builder.test(core,projection);
assert.ok(full>=45);
vm.runInContext('RAW_.TM = '+JSON.stringify(scope().actor),core);
assert.equal(Builder.build(source().packet,scope(),core),null);
assert.ok(Builder.buildThreeShopFixture(source().packet,scope(),core));
console.log('PASS '+full+' eleven-shop source checks and strict separation of fixture sizes');
