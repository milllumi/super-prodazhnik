const assert=require('node:assert/strict');
const D=require('../day-presentation');
const d='03.02.2028', x='02.02.2028', y='01.02.2028';
const mk=(name, plan, days, planSrc='месяц')=>({name,dirs:[{key:'phones',plan,days,planSrc}]});
const shopA=mk('Салон А',2900,[{d:y,v:60},{d:x,v:40},{d,v:220},{d:'31.01.2028',v:50000}]);
const shopB=mk('Салон Б',5800,[{d:y,v:410},{d:x,v:null},{d,v:0}]);
const missing=mk('Неизвестно',100,[{d,v:null}],'на дату');
const view={month:'Февраль 2028',salons:[shopA,shopB],daysPassed:3};
const sheetPlan={period:'02.2028',shops:[
 {name:'Салон А',directions:{phones:[{value:100,verified:true},{value:125,verified:true},{value:200,verified:true},{value:100,verified:false},{value:100,verified:false}]}},
 {name:'Салон Б',directions:{phones:[{value:190,verified:true},{value:190,verified:true},{value:190,verified:true}]}},
]};

assert.deepEqual(D.matrixCalendar(view,true),['04.02.2028',d,x,y]);
assert.deepEqual(D.matrixCalendar(view,false),[d,x,y]);
assert.deepEqual(D.matrixCalendar({month:'Февраль 2028',salons:[]},true),[y]);
assert.equal(D.matrixCalendar({month:'Февраль 2028',salons:[],daysPassed:29},true)[0],'29.02.2028');
const out=D.matrix(view.salons,{mode:'day',date:d,sheetPlan});
assert.equal(out.rows[0].values.phones.plan,200);
assert.ok(Math.abs(out.rows[0].values.phones.pct-110)<1e-10);
assert.equal(out.rows[1].values.phones.plan,190);
assert.equal(out.rows[1].values.phones.fact,0);
assert.equal(out.rows[1].values.phones.pct,0);
assert.equal(out.total.values.phones.plan,390);
assert.equal(out.total.values.phones.pct,220/390*100);
const plan=D.matrix([shopA,shopB,missing],{mode:'plan',date:x,sheetPlan});
assert.equal(plan.rows[1].values.phones.plan,190,'base does not shrink when ahead');
assert.equal(plan.rows[2].values.phones.plan,null,'as-of fallback is not the monthly plan');
const sliced=D.matrix([shopA,shopB],{mode:'day',date:x,sheetPlan,salon:'Салон Б'});
assert.equal(sliced.rows.length,1);
assert.equal(sliced.rows[0].values.phones.fact,null);
assert.equal(sliced.total.values.phones.pct,null);
const h=D.renderMatrix(out);
assert.equal((h.content.match(/colspan="3"/g)||[]).length,5);
assert.match(h.content,/<tfoot>.*Итого/);
assert.match(h.text(),/Телефоны · %/);
assert.match(h.text(),/Салон Б	190	0	0%/);
assert.match(h.content,/>0<\/td>/);
assert.doesNotMatch(h.content,/Закрытие, %/);
assert.match(D.renderMatrix(sliced).content,/data-xl-number="">—/);
const decimal=D.renderMatrix(D.matrix([mk('Дробный',100,[{d,v:19.97}])],{mode:'day',date:d,sheetPlan:{
 period:'02.2028',shops:[{name:'Дробный',directions:{phones:[null,null,{value:20.01,verified:true}]}}]
}}));
assert.match(decimal.text(),/Дробный	20	20	99,8%/);
assert.ok(decimal.content.includes(`data-xl-number="${19.97/20.01*100}"`));
assert.match(decimal.content,/data-tone="watch" title="От 85% до 100% \(оценка до округления\)">99,8%/);
assert.match(h.content,/data-tone="met" title="План выполнен">110%/);
assert.match(h.content,/data-tone="critical" title="Ниже 85%">0%/);
assert.match(h.content,/data-tone="no-data" title="Нет полного факта">—/);
assert.doesNotMatch(decimal.content,/19[,.]97|20[,.]01/);
const ph=D.renderMatrix(plan);
assert.equal((ph.content.match(/colspan="1"/g)||[]).length,5);
assert.doesNotMatch(ph.content,/>%<\/th>/);
assert.match(ph.text(),/План на день · 02.02.2028/);
const datedPreview=D.renderMatrix(D.matrix([shopA,shopB],{mode:'plan',date:d,sheetPlan:{
  period:'02.2028',shops:[{name:'Салон А',directions:{ins:[null,null,{value:800,verified:false}]}},
    {name:'Салон Б',directions:{ins:[null,null,{value:900,verified:true}]}}]
}}));
assert.match(datedPreview.content,/Предварительно: Страховки · 1 из 2/);
assert.match(datedPreview.text(),/Предварительно: Страховки · 1 из 2/);

const clock=new Date('2028-02-04T21:03:00Z');
assert.deepEqual(D.workDates(clock),{today:'05.02.2028',yesterday:'04.02.2028'});
const stale=D.matrixSelection(view,'plan',null,clock);
assert.equal(stale.date,'05.02.2028');
assert.equal(stale.preliminary,true);
assert.match(D.renderMatrix(D.matrix(view.salons,{mode:'plan',date:stale.date,sheetPlan}),stale).content,/План предварительный/);
const missingDay=D.matrixSelection(view,'day',null,clock);
assert.equal(missingDay.date,'04.02.2028');
assert.equal(D.renderMatrix(D.matrix(view.salons,{mode:'day',date:missingDay.date}),missingDay).copyable,false);
const boundary=D.matrixSelection(view,'plan',null,new Date('2028-02-29T21:04:00Z'));
assert.equal(boundary.date,'01.03.2028');
assert.equal(boundary.hasMonth,false);
const boundaryTable=D.matrix(view.salons,{mode:'plan',date:boundary.date,hasMonth:boundary.hasMonth});
assert.equal(boundaryTable.rows[0].values.phones.plan,null);
assert.equal(D.renderMatrix(boundaryTable,boundary).copyable,false);
assert.equal(D.matrixSelection(view,'day',y,clock).date,y);
{
  const shops=['Салон А','Салон Б'].map((name,i)=>({name,dirs:[
    {key:'acc',days:[{d,v:20+i}]},
    ...(i?[{key:'phones',days:[{d,v:null}]}]:[]),
  ]}));
  const asOf=new Date('2028-02-04T10:00:00Z');
  const past={month:'Февраль 2028',salons:shops,lastCheck:'04.02.2028 10:52'};
  const selected=D.matrixSelection(past,'day',d,asOf);
  assert.equal(selected.pastLoaded,true);
  const closed=D.matrix([...shops,missing],{...selected,mode:'day',sheetPlan});
  assert.equal(closed.rows[0].values.phones.fact,0);
  assert.equal(closed.rows[0].values.phones.pct,0);
  assert.equal(closed.rows[1].values.phones.fact,0,'null sparse pivot cell on covered day');
  assert.equal(closed.rows[2].values.phones.fact,null,'never infer zero for an uncovered salon');
  assert.equal(closed.total.values.phones.partialFact,true);
  const total=D.matrix(shops,{...selected,mode:'day',sheetPlan}).total.values.phones;
  assert.equal(total.fact,0);
  assert.equal(total.pct,0);
  assert.equal(total.partialFact,false);
  assert.match(D.renderMatrix(closed).text(),/Салон А	200	0	0%/);
  assert.equal(D.matrixSelection({...past,lastCheck:'03.02.2028 20:40'},'day',d,asOf).pastLoaded,false,'no completed-day evidence');
  assert.equal(D.matrixSelection(past,'day',d,new Date('2028-02-03T19:00:00Z')).pastLoaded,false,'today is not filled from absence');
  assert.equal(D.matrix(shops,{...selected,pastLoaded:false,mode:'day',sheetPlan}).rows[1].values.phones.fact,null);
}
const duplicate=D.matrix([mk('Дубль',100,[{d,v:20},{d,v:30}])],{mode:'day',date:d,sheetPlan});
assert.equal(duplicate.rows[0].values.phones.fact,null,'duplicate dates are ambiguous, not first-row wins');
for(const [v,expected] of [[99.999,'<100%'],[84.999,'<85%'],[99.6,'99,6%']]){
 const m=D.renderMatrix(D.matrix([mk('Порог',100,[{d,v}])],{mode:'day',date:d,sheetPlan:{period:'02.2028',shops:[{name:'Порог',directions:{phones:[null,null,{value:100,verified:true}]}}]}}));
 assert.ok(m.text().includes(expected));assert.ok(m.content.includes(expected.replace('<','&lt;')));
}
console.log('PASS matrix: leap month, sheet plan and prior month isolation, true zeros, fallback plan, totals, all groups and export');
