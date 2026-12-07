const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const crypto=require('node:crypto');
const D=require('../day-presentation');
const html=fs.readFileSync('index.html','utf8');
const historic='e5111afe6035cd02bcf6eeaac4156107d151610ea7eaca411a6e2b217c8416a7';
const body=html.match(/^function dayPlanOf\([^]*?^\}/m)[0];
assert.equal(crypto.createHash('sha256').update(body).digest('hex'),historic,'original formula byte-for-byte unchanged');
const c=vm.createContext({byDate:(a,b)=>parseInt(a)-parseInt(b)});
vm.runInContext(body,c);
const g=(f,p)=>D.grade(f,p).key;
assert.deepEqual([g(84.999,100),g(85,100),g(99.999,100),g(100,100),g(130,100)],['critical','watch','watch','met','met']);
assert.equal(D.showPct(D.grade(99.999,100)),'&lt;100%');
assert.equal(D.showPct(D.grade(84.999,100)),'&lt;85%');
assert.equal(g(0,100),'critical');
assert.equal(g(null,100),'no-data');
assert.equal(g(1,0),'no-plan');
assert.equal(g(1,null),'no-plan');
const a='05.12.2026',b='06.12.2026';
const mk=(name,f,plan=1000,sim=9)=>({name,dirs:[
  {key:'phones',fact:f,plan,days:[{d:a,v:100},{d:b,v:f}]},
  {key:'sim',fact:sim,plan:100,days:[{d:a,v:7},{d:b,v:sim}]}
]});
const shops=[mk('Салон A',0),mk('Салон Б',null),mk('Салон В',34),mk('Салон Г',100,0)];
const out=D.build(shops,{mode:'day',date:b,metric:'phones',salon:'Салон A'},c.dayPlanOf);
assert.equal(out.rows.length,1);assert.equal(out.total.fact,0);assert.equal(out.total.plan,900/26);assert.equal(out.total.rating.key,'critical');
const all=D.build(shops,{mode:'day',date:b,metric:'phones'},c.dayPlanOf);
assert.equal(all.missing,1);assert.equal(all.unplanned,1);assert.equal(all.total.fact,134);assert.equal(all.total.gap,null);assert.equal(all.total.rating.key,'no-data');
const screen=D.render(all,{short:x=>x,under:true,live:false}).content;
assert.match(screen,/Нет данных/);assert.match(screen,/Нет плана/);assert.match(screen,/Салон A/);assert.match(screen,/Салон В/);assert.doesNotMatch(screen,/title="Салон Г"/);
const plan=D.build(shops,{mode:'plan',date:'07.12.2026',metric:'sim',salon:'Салон A'},c.dayPlanOf);
assert.equal(plan.total.plan,(100-7-9)/25);assert.equal(plan.total.rem,84);assert.equal(plan.unit,'шт.');
assert.equal(D.options(shops,true)[0],'07.12.2026');
assert.equal(D.options(shops,false)[0],b);
console.log('PASS daily grade boundaries, no data / no plan / zero, original daily plan formula, scope, same units and missing-fact safeguards');
