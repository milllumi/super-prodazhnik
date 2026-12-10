'use strict';
const fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,p),'utf8');
const client=require('./management-month-client-b2b.cjs');
const a=read('management-month-b2a.cjs');
const harness=a.slice(0,a.indexOf('function run('))+a.slice(a.indexOf('function run('),a.indexOf('module.exports=')).replace('const build=(s=snap,t=scope,f=null)=>month(s,t,f),o=build();','exercise(snap,scope,month); return 0;\n const build=(s=snap,t=scope,f=null)=>month(s,t,f),o=build();')+'\nrun();';
function exercise(snap,scope,month){
 let n=0;const ck=(x,label)=>{if(!x)throw Error('assertion '+(n+1)+': '+label);n++;},clone=x=>JSON.parse(JSON.stringify(x));
 const d=month(snap,scope),v=client.view(d,scope);
 ck(!!client.read(d,scope),'full response');ck(v.rows.length===11,'all rows');ck(v.filters.length===12,'all filter choices');ck(v.directions.length===5,'directions');
 ck(v.scopeTotals.phones.monthly===1000&&v.scopeTotals.phones.observedSubtotal===15,'totals');
 ck(v.underperforming===null&&!v.underFilterEnabled&&v.chart===null,'no unconfirmed grades/charts');
 ck(v.auditOnly&&!v.servingReady&&!v.sourceComplete,'gates');
 for(const id of ['phones','acc','serv','sim','ins']){
  for(const s of scope.shops){const x=client.view(d,scope,s.code,id);ck(x.rows.length===1&&x.rows[0].code===s.code,'selection '+id);ck(x.scopeTotals[id].monthly===1000,'territory invariant');ck(x.selectedTotals[id].monthly===d.rows.find(r=>r.shop.code===s.code).directions[id].monthly,'selected sum');}
  const x=client.exportModel(d,scope,null,id,false);ck(x.table.rows.length===12,'direction export');ck(x.table.rows.every(r=>r[2]===(id==='sim'?'шт.':'₽')&&r[9]===null&&r[10]===null&&r[11]===null),'units and unknowns');
  const cell=client.cells(v.rows[0].directions[id],id);ck(cell.planState==='Нулевой план'&&cell.observed.startsWith('0 ')&&cell.fact==='—'&&cell.pct==='—','zero vs unknown');
  ck(client.cells(v.rows[3].directions[id],id).observationState==='Нет наблюдений','no observations');
 }
 const full=client.exportModel(d,scope,null,'phones',true);ck(full.table.rows.length===60,'full report');
 const one=client.exportModel(d,scope,'demo-1','phones',true);ck(one.table.rows.length===15,'selected full and territory totals');ck(one.table.rows.filter(r=>r[0].startsWith('Демо')).every(r=>r[0]==='Демо 1'),'no unselected salon rows');
 ck(client.exportText(d,scope,'demo-1').includes('Наблюдаемые продажи (не факт)'),'export caveat');ck(client.exportText(d,scope,'demo-1').includes('—'),'null text');
 ck(client.view(d,scope,'foreign')===null&&client.exportModel(d,scope,'foreign')===null,'foreign filter');ck(client.view(d,scope,null,'unknown')===null,'invalid metric');
 ck(client.read(month(snap,scope,'demo-1'),scope)===null,'server filtered response rejected');
 const local=clone(snap);local.role='РТТ';local.shops=local.shops.slice(0,2);const localScope={...scope,role:'РТТ',shops:scope.shops.slice(0,2)},ld=month(local,localScope);
 ck(client.view(ld,localScope).scopeTotals.phones.monthly===100,'local totals');ck(client.read(d,localScope)===null,'overscope');ck(client.exportModel(ld,localScope,null,'phones',true).table.rows.length===15,'local full');ck(!client.exportText(ld,localScope).includes('Демо 3'),'no foreign exports');
 const partial=clone(snap);partial.shops[0].directions.phones.monthly=null;partial.shops[0].directions.phones.planState='conflict';const pd=month(partial,scope);
 ck(client.read(pd,scope)!==null&&client.cells(pd.scopeTotals.phones,'phones').planState==='План не подтверждён','partial plan');
 const edit=fn=>{const x=clone(d);fn(x);return x;},r=x=>x.rows[0].directions.phones;
 for(const [label,mut] of [
 ['extra field',x=>x.token='secret'],['source complete',x=>x.sourceComplete=true],['serve',x=>x.servingReady=true],['payroll',x=>x.payrollConfirmed=true],['period',x=>x.period='2026-11'],['role',x=>x.role='СП'],['date',x=>x.asOf='09.12.2026'],['selection',x=>x.selection='demo-1'],['wrong count',x=>x.scopeShopCount=10],['missing row',x=>x.rows.pop()],['duplicate',x=>x.rows[1]=x.rows[0]],['foreign',x=>x.rows[0].shop.code='foreign'],['wrong brand',x=>x.rows[0].shop.brand='foreign'],
 ['mixed unit',x=>r(x).unit='count'],['fake fact',x=>r(x).fact=0],['fake pct',x=>r(x).pct=100],['fake forecast',x=>r(x).forecast=0],['fake complete',x=>r(x).complete=true],['bad plan',x=>r(x).monthly=-1],['bad count',x=>r(x).observedCells=11],['bad expected',x=>r(x).expectedCells=9],['bad comparison',x=>r(x).comparison.raw_only=0],['bad plan state',x=>r(x).planStates.matched=0],['unknown subtotal',x=>r(x).observedSubtotal=null],['fake total',x=>x.scopeTotals.phones.observedSubtotal=999],['fake selected total',x=>x.selectedTotals.phones.monthly=999],['extra direction',x=>x.rows[0].directions.other={}],['fake row field',x=>r(x).secret='x'],['bad plan completeness',x=>r(x).planComplete=false]
 ])ck(client.read(edit(mut),scope)===null,label);
 const malicious=clone(snap),ms=clone(scope);malicious.shops[0].shop.name='=1+1';ms.shops[0].name='=1+1';
 ck(client.exportText(month(malicious,ms),ms).includes("'=1+1"),'paste formula escaped');
 console.log('PASS '+n+' management monthly client/export assertions');
}
new Function('exercise',harness)(exercise);
