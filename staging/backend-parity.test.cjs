'use strict';
// Exercise the integrated Apps Script functions. No external book, cache or network.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const c = vm.createContext({});
vm.runInContext(fs.readFileSync(require.resolve('../Code.gs'), 'utf8'), c);
let checks = 0;
function eq(actual, expected) {
  assert.strictEqual(actual, expected);
  checks++;
}
const rates = [];
rates[6] = 'Демо';
rates[7] = 50;
rates[10] = 150;
rates[11] = 120;
rates[12] = 100;
rates[14] = 'Тест';
rates[17] = 'A';
let grades = ['B'];
const cache = new Map();
const book = {getName: () => 'KPI ОСС Декабрь 26'};
const ss = {};
const income = {month:'Декабрь 2026', byName:{тест:{gtotal:1000, groups:[], days:[{d:'01.12.2026',v:1000}]}}};
const employee = {k:'тест',name:'Тест',rated:true,tt:'Демо',wt:190,planH:200};
Object.assign(c, {
  cached_(key, ttl, load) {
    if (!cache.has(key)) cache.set(key, load());
    return cache.get(key);
  },
  kpiSpreadsheetIdRaw_: () => 'fixture',
  SpreadsheetApp: {openById: () => book},
  sheetByName_: source => source === ss ? {getDataRange:()=>({getDisplayValues:()=>[[],rates]})} : {
    getLastRow:()=>2+grades.length,getLastColumn:()=>3,
    getRange:r=>({getDisplayValues:()=>r===2?[['Сотрудник','Должность','Грейд']]:grades.map(g=>['Тест','Продавец',g])})
  },
  dlModel_:()=>({rows:[employee,{...employee,rated:false}]}),incomeModel_:()=>income,
  readIncome_:()=>income,readPlan_:()=>[{name:'Тест',tt:'Демо',metrics:[{key:'acc',fact:123.6}]}],
  readSchedule_:()=>({people:{},cal:[]}),avatarRatingKeys_:()=>({}),lastCheck_:()=>null,
  primarySalon_:()=>'',next3_:()=>[],screenQty_:()=>0,ratingsFor_:()=>[],
  pttLive_:(_ss,_session,amount)=>amount
});
function payroll() {
  const {rows}=c.dlBonusCompute_(ss);
  eq(rows.length,1);
  return rows[0];
}
function seller() {
  return c.sellerData_(ss,{key:'тест'},[{key:'тест',manager:false}]);
}
// Q24: the December overlay must not mutate the cached historical rate book.
eq(c.salaryBook_(ss).grade.тест,'A');
const row=payroll();
eq(row.grade,'B');
eq(row.protectionProvisional,true);
eq(row.protNow,20600);
eq(row.totalProt,21600);
eq(row.fcProt,21600);
eq(row.zpNow,31100);
eq(row.zp,31600);
eq(c.salaryBook_(ss).grade.тест,'A');
const personal=seller();
eq(personal.grade,'B');
eq(personal.pttMultiplier,1000);
eq(personal.rating[0].score,124);
eq(personal.bonus.total,1000);
for (const [source,grade] of [[[''],'C'],[['Не определён'],'C'],[[],null],[['A','B'],null],[['#N/A'],null]]) {
  grades=source;
  cache.clear();
  const result=payroll();
  eq(result.grade,grade);
  eq(result.totalProt,grade?18000:null);
  eq(result.zpNow,grade?27500:null);
  eq(seller().grade,grade||'');
}
income.month='Ноябрь 2026';
eq(payroll().grade,'A');
eq(seller().pttMultiplier,null);
eq(seller().grade,'A');
for (const [plan,fact,pct,rest] of [[0,0,100,0],[100,-5,-5,105],[100,130,130,-30],[null,0,null,null],[10,null,null,null]]) {
  const progress=c.kpiResultProgress_(plan,fact);
  eq(progress.pct,pct);
  eq(progress.rest,rest);
}
const config=c.bonusSeasonConfig_('янв-июнь = 1,1\nиюль - дек = 0,9');
eq(config.status,'source');
eq(c.bonusSeason_('30.06.2026',config),1.1);
eq(c.bonusSeason_('01.07.2026',config),0.9);
console.log('PASS '+checks+' integrated synthetic backend assertions');

// Q24 / Q18. Isolate the grade and hour cap, keeping the salary rate unchanged.
const earlier=checks;
income.month='Декабрь 2026';
for(const [grade,rate] of [['A',150],['B',120],['C',100]]){
  grades=[grade];cache.clear();
  for(const hours of [179,180,181]){
    employee.wt=hours;
    employee.planH=hours;
    const floor=rate*(hours===179?179:180);
    for(const delta of [-1,0,1]){
      const earned=floor+delta;
      income.byName.тест.gtotal=earned;
      income.byName.тест.days[0].v=earned;
      const r=payroll();
      eq(r.grade,grade);eq(r.rate,rate);
      eq(r.protNow,delta<0?1:0);
      eq(r.totalProt,floor+Math.max(delta,0));
      eq(r.salary,50*hours);
      eq(r.zpNow,50*hours+r.totalProt);
      eq(r.protectionProvisional,true);
      eq(seller().grade,grade);
      eq(seller().pttMultiplier,earned);
      eq(c.salaryBook_(ss).grade.тест,'A');
    }
  }
}
console.log('PASS '+(checks-earlier)+' December grade and protection boundary assertions');

// Refresh only the synthetic December grade cache. Keep the historical book warm.
const transitionStart=checks;
const historical=c.salaryBook_(ss);
employee.wt=160;employee.planH=160;
income.byName.тест.gtotal=1000;income.byName.тест.days[0].v=1000;
for(const [source,grade,rate] of [
  [['B'],'B',120],[['A','B'],null,null],[['C'],'C',100],
  [[],null,null],[['A'],'A',150],[['#REF!'],null,null],[['B'],'B',120]
]){
  grades=source;
  eq(cache.delete('seller:grades:2026-12:fixture'),true);
  income.month='Декабрь 2026';
  const december=payroll();
  eq(december.grade,grade);eq(december.totalProt,grade?160*rate:null);
  eq(december.zpNow,grade?160*(rate+50):null);eq(seller().grade,grade||'');
  income.month='Ноябрь 2026';
  eq(payroll().grade,'A');eq(seller().grade,'A');eq(c.salaryBook_(ss),historical);
  eq(historical.grade.тест,'A');
}
// Q25: exercise actual sale and return amounts. Synthetic inputs only.
c.catFor_=()=>'A';
for(const [value,status,first,second] of [
  ['янв-июнь = 1,1\nиюль-дек = 0,9','source',1.1,0.9],
  ['янв — июнь = 1.25 июль — дек = 0,75','source',1.25,0.75],
  ['янв-июнь = 0 июль-дек = 1','invalid',1.1,0.9],
  ['','missing',1.1,0.9]
]){
  const season=c.bonusSeasonConfig_(value);
  eq(season.status,status);
  const table={season,rates:{'услуги | настройки':{A:0.1}},tariffs:{демо:{grp:'группа'}}};
  table.rates.группа={A:25};
  for(let m=1;m<=12;m++){
    const d='01.'+String(m).padStart(2,'0')+'.2026',factor=m<=6?first:second;
    eq(c.bonusSeason_(d,season),factor);
    for(const k of [-100,0,100]){
      const amount=c.rowBonus_({d,k,g:'Услуги'},{serv:1},table);
      eq(Math.abs(amount-k*0.1*factor)<1e-9,true);
    }
    eq(c.rowBonus_({d,g:'Сим-карты',n:'Демо'},{excl:0},table),25);
    eq(c.rowBonus_({d,g:'Сим-карты',n:'Демо'},{excl:1},table),0);
  }
}
console.log('PASS '+(checks-transitionStart)+' grade refresh and seasonal payout assertions');

// Change only the isolated KPI book pointer. Do not clear the shared salary cache.
const bookStart=checks;
let pointer='north';
const books={
  north:['KPI ОСС Декабрь 26',['В'],'B',120],
  south:['KPI ОСС Декабрь 2026',['С'],'C',100],
  old:['KPI ОСС Ноябрь 26',['A'],null,null],
  conflict:['KPI ОСС Декабрь 26',['A','C'],null,null],
  empty:['KPI ОСС Декабрь 26',[''],'C',100]
};
const opens=[];
c.kpiSpreadsheetIdRaw_=()=>pointer;
c.SpreadsheetApp.openById=id=>{
  opens.push(id);
  const [name,rows]=books[id];
  grades=rows;
  return {getName:()=>name};
};
for(const id of ['north','south','old','north','conflict','empty','south','']){
  pointer=id;
  const [,,expected,rate]=books[id]||[null,null,null,null];
  income.month='Декабрь 2026';
  const december=payroll();
  eq(december.grade,expected);
  eq(december.totalProt,expected?160*rate:null);
  eq(seller().grade,expected||'');
  eq(seller().pttMultiplier,1000);
  income.month='Ноябрь 2026';
  eq(payroll().grade,'A');eq(seller().grade,'A');
  eq(seller().pttMultiplier,null);
  eq(c.salaryBook_(ss),historical);
}
eq(opens.join(','),'north,south,old,conflict,empty');
console.log('PASS '+(checks-bookStart)+' isolated KPI book and period transition assertions');
