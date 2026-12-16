const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync(require('node:path').join(__dirname,'../Code.gs'),'utf8');
const ctx=vm.createContext({}); 
for(const name of ['norm_','receiptDashDate_','attTaskKey_','receiptDashType_','attTaskPhone_','attTaskPerson_']){
 const start=src.indexOf('function '+name+'(');assert(start>=0,name);
 const end=src.indexOf('\n}',start);
 const line=src.indexOf('\n',start);
 const one=src.slice(start,line);
 vm.runInContext(one.trim().endsWith('}')?one:src.slice(start,end+2),ctx);
}
vm.runInContext(src.slice(src.indexOf("const SEA_BATTLE_FIRST_=")),ctx);
const row=(c,d,s,n,g,k,q=1,e='Тестов Иван')=>({c,d,s,n,g,k,q,e});
const pair=(c,d,s,price=40000,pack=2990)=>[row(c,d,s,'Смартфон Тест','Смартфоны',price),row(c,d,s,'Пакет услуг Тест','Услуги',pack)];
const rows=[...pair('001','07.12.2026','А'),...pair('001','08.12.2026','А'),...pair('001','07.12.2026','Б'),...pair('002','06.12.2026','А'),...pair('003','07.12.2026','А',39999),...pair('004','07.12.2026','А',40000,2989),row('005','07.12.2026','А','Смартфон Тест','Смартфоны',80000,3),row('005','07.12.2026','А','Пакет услуг Тест','Услуги',2990),...pair('006','07.12.2026','Чужая'),...pair('001','07.12.2026','А'),row('007','07.12.2026','А','Кнопочный телефон','Телефоны',50000),row('007','07.12.2026','А','Пакет услуг','Услуги',2990)];
ctx.rows=rows;const report=vm.runInContext("seaBattleRollup_(rows,new Set(['а','б']),[])",ctx);
assert.equal(report.checks.filter(r=>r.type==='smart').length,4);
assert.equal(report.checks.filter(r=>r.type==='pack').length,6);
assert.equal(report.checks.filter(r=>r.s==='а'&&r.type==='smart').length,3);
assert.equal(report.checks.filter(r=>r.s==='а'&&r.type==='pack').length,5);
assert.equal(report.checks[0].d,'2026-12-08');
assert.equal(report.checks.filter(r=>r.c==='001'&&r.s==='а'&&r.d==='2026-12-07').length,2);
assert.equal(report.checks.filter(r=>r.c==='003'&&r.type==='pack').length,1);
assert.equal(report.checks.filter(r=>r.c==='004'&&r.type==='smart').length,1);
assert.equal(report.checks.filter(r=>r.c==='007'&&r.type==='smart').length,0);
const only=[row('101','07.12.2026','А','Смартфон Тест','Смартфоны',40000,1,'Тестов Иван'),row('102','07.12.2026','А','Пакет услуг','Услуги',2990,1,'Другов Петр'),row('101','07.12.2026','А','Пакет услуг','Услуги',2990,1,'Тестов Петр'),row('103','07.12.2026','А','Смартфон Тест','Смартфоны',40000,1,'Тестов Иван')];
ctx.only=only;const independent=vm.runInContext("seaBattleRollup_(only,new Set(['а']),[])",ctx);
assert.equal(independent.checks.length,4);
assert.equal(independent.checks.find(r=>r.c==='101'&&r.type==='pack').n,'Тестов Петр');
assert.equal(independent.checks.find(r=>r.c==='101'&&r.type==='smart').n,'Тестов Иван');
const client=vm.createContext({});vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'../sea-battle.js'),'utf8'),client);
client.rows=report.checks;assert.equal(vm.runInContext("SeaBattle.model(rows,'а','','smart').selected.length",client),3);
assert.equal(vm.runInContext("SeaBattle.model(rows,'а','','pack').selected.length",client),5);
assert.equal(vm.runInContext("SeaBattle.model(rows,'а','тестов иван','pack').selected.length",client),5);
console.log('Sea battle receipt/date/price/scope/filter checks passed');

// Server authorization is checked before any access to business rows.
let salesRead=0;ctx.ss_=()=>({});ctx.sessionUser_=()=>null;ctx.salesRows_=()=>{salesRead++;return {rows:[]}};
assert.equal(vm.runInContext("seaBattleReport_({token:'invalid'}).error",ctx),'auth');
for(const role of ['ПТТ','РТТ','УТТ']){
 ctx.sessionUser_=()=>({roleTitle:role});
 assert.equal(vm.runInContext("seaBattleReport_({token:'test'}).error",ctx),'forbidden');
}
ctx.sessionUser_=()=>({roleTitle:'ТМ',name:'Тестов Иван',key:'tm'});
ctx.readAccessRaw_=()=>[{roleTitle:'ТМ',name:'Тестов Иван',key:'tm'}];
ctx.attTaskBindings_=()=>({allowed:new Map()});
assert.equal(vm.runInContext("seaBattleReport_({token:'test'}).error",ctx),'no_bindings');
assert.equal(salesRead,0);
ctx.attTaskBindings_=()=>({allowed:new Map([['tm',new Set(['а'])]])});
ctx.readSalonSheet_=()=>({salons:{'А':{}}});
const empty=vm.runInContext("seaBattleReport_({token:'test'})",ctx);
assert.equal(empty.version,2);assert.equal(empty.latest,'');assert.equal(empty.checks.length,0);assert.equal(empty.salons.length,1);
console.log('Sea battle authorization and empty-source checks passed');

const contract={version:2,role:'ТМ',first:'2026-12-07',latest:report.latest,salons:report.salons,checks:report.checks};
assert.equal(client.SeaBattle.validReport(contract),true);
assert.equal(client.SeaBattle.validReport({...contract,latest:'',checks:[]}),true);
assert.equal(client.SeaBattle.validReport({...contract,latest:'2026-12-06',checks:[]}),true);
const invalid=change=>{const x=structuredClone(contract);change(x);assert.equal(client.SeaBattle.validReport(x),false);};
invalid(x=>x.checks.push({...x.checks[0]}));
invalid(x=>{x.checks[0].s='чужая';});
invalid(x=>{x.checks[0].d='2026-12-06';});
invalid(x=>{x.latest='2026-02-30';});
invalid(x=>{x.role='РТТ';});
invalid(x=>{x.first='2026-12-06';});
invalid(x=>{x.salons.push({...x.salons[0]});});
invalid(x=>{x.checks[0].e=null;});
assert.equal(client.SeaBattle.validReport({...contract,error:'forbidden'}),false);
console.log('PASS client rejects malformed, duplicate and out-of-scope reports; missing data remains distinct from zero');
