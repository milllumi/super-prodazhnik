'use strict';
// S03: synthetic widths only. This does not certify external formulas or approve range edits.
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const c=vm.createContext({});
vm.runInContext(fs.readFileSync(require.resolve('../Code.gs'),'utf8'),c);
let checks=0;
function eq(actual,expected){assert.deepStrictEqual(actual,expected);checks++}
const pad=(r,w)=>Array.from({length:w},(_,i)=>r[i]??'');
const values=[['Магазин','Сотрудник','Факт','Магазин УТ','Итого'],
  ['А','Тест',8,'А',13],['Б','Тест',5,'Б',13]];
for(const width of [5,32,56]){
  const rows=values.map(row=>pad(row,width));
  if(width>5)rows[1][width-1]=999;
  const sh={getLastRow:()=>rows.length,getRange:(r,k,n,w)=>{
    eq([r,k,n,w],[1,1,3,5]);
    return {getValues:()=>rows.map(row=>row.slice(0,w))};
  }};
  c.sheetByName_=(_,name)=>{eq(name,'Рабочее время сотрудников');return sh};
  const [headers,...data]=c.q34TeamHoursRead_({});
  eq(headers,values[0]);
  const summary=c.pttHoursSummary_(headers,data,'тест');
  eq([summary.hours,summary.salon,summary.salonHours],[13,'А',8]);
  eq(c.pttHoursSummary_(headers.slice(0,4),data,'тест'),null);
  data[0][4]=12;
  eq(c.pttHoursSummary_(headers,data,'тест'),null);
}
const eco=[['','','','','Тел, руб','','Аксесс','','Услуги','','Страховки','','Кредиты',''],
  ['ТМ','Бренд','Наименование ТТ','Код',...Array(5).fill(['План, руб','Факт, руб']).flat()],
  [],['Т','БЛН','А','001',999,80,999,180,999,280,999,380,999,480]];
for(const width of [68,74]){
  const plan=[pad(['meta'],width),pad(['ТМ','Бренд','Салон','Телефоны','Аксесс','Услуги','Страховки'],width),
    pad(['Т','БЛН','А',100,200,300,400],width)];
  const read=()=>c.kpiResultMoney_(plan,eco,plan[2],eco[3]);
  eq(read().values.credRev.plan,null);
  plan[1][width-1]='Кредитование';
  plan[2][width-1]=0;
  eq(read().values.credRev.plan,0);
  eq(read().issues.length,0);
  plan[2][width-1]=500;
  eq(read().values.credRev.plan,500);
  eq(read().values.credRev.fact,480);
  plan[1][7]='Кредитование';
  eq(read().values.credRev.plan,null);
  eq(read().issues.length,1);
}
console.log('PASS '+checks+' synthetic source-width assertions');
