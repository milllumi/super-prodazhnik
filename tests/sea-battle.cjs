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
assert.equal(report.checks.length,3);assert.equal(report.checks.filter(r=>r.s==='а').length,2);assert.equal(report.checks[0].d,'2026-12-08');
const client=vm.createContext({});vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'../sea-battle.js'),'utf8'),client);
client.rows=report.checks;assert.equal(vm.runInContext("SeaBattle.model(rows,'а','').selected.length",client),2);
console.log('Sea battle receipt/date/price/scope/filter checks passed');
