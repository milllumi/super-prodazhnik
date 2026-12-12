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

// Exercise the actual downstream chain without replacing plan or hour calculations.
const initialChecks=checks;
function downstream(planWidth,hoursWidth){
  const schedule=Array.from({length:7},()=>Array(88).fill(''));
  for(const [i,name] of ['Первый','Второй'].entries()){
    const row=schedule[5+i];
    for(const [col,value] of Object.entries({E:name,AO:20,BZ:10,AS:40,CB:'СП',CC:name,CD:'Демо',CE:160,CI:1,CJ:i?120:40})){
      row[c.colIdx_(col)]=value;
    }
  }
  const headers=pad(['Регион','ТМ','Бренд','Зона','Салон','SIM-карты итого','','','Телефоны','Аксесс','','','Услуги'],planWidth);
  headers[planWidth-1]='Страховки';
  const data=pad(['','Т','БЛН','','Демо',120,'','',400,'20000%','','',80],planWidth);
  data[planWidth-1]=160;
  const plan=[headers,data];
  const hours=[values[0],['А','Первый',30,'Демо',30],['А','Второй',90,'Демо',90]].map(r=>pad(r,hoursWidth));
  const grid=rows=>({getDataRange:()=>({getDisplayValues:()=>rows})});
  const sheets={'План':grid(plan),'Рабочее время сотрудников':grid(hours),'График':{
    getLastRow:()=>schedule.length,getLastColumn:()=>88,getRange:(r,k,n,w)=>{
      eq([r,k,n,w],[1,1,7,88]);
      return {getDisplayValues:()=>schedule};
    }
  }};
  Object.assign(c,{cached_:(_key,_ttl,read)=>read(),sheetByName_:(_,name)=>sheets[name],
    creditRows_:()=>({rows:[]}),empFacts_:()=>({первый:{phones:25},второй:{phones:150}})});
  const ss={};
  const byEmployee=()=>{
    const result=c.dlModel_(ss).rows;
    eq(result.length,2);
    return ['первый','второй'].map(key=>result.find(r=>r.k===key));
  };
  const rows=byEmployee();
  eq(rows.map(r=>r.name),['Первый','Второй']);
  eq(Array.from(rows,r=>r.wt),[30,90]);
  eq(Array.from(rows,r=>r.factH),[40,40]);
  eq(Array.from(rows,r=>r.planH),[160,160]);
  for(const [key,total] of Object.entries({phones:400,sim:120,acc:200,serv:80,ins:160})){
    eq(rows[0].plan[key],total/4);
    eq(rows[1].plan[key],total*3/4);
  }
  eq(rows[0].day.phones,7.5);eq(rows[1].day.phones,15);
  eq(rows[0].fc.phones,0.5);eq(rows[1].fc.phones,1);
  // A missing employee total must not be reported as a confirmed zero.
  hours[1][4]='';
  eq(byEmployee()[0].wt,null);
  hours[1][4]=0;
  eq(byEmployee()[0].wt,0);
  data[8]=0;
  eq(c.readMonthPlanRaw_(ss)['демо'].phones,0);
  eq(byEmployee()[0].plan.phones,null);
  // A legacy fallback may replace a zero with a positive goals amount.
  // Record this behavior separately from the authorized staging report.
  sheets['Цели']=grid([['','','','Телефоны','План на день'],['','','Демо',800,40]]);
  eq(c.planMonthMerged_(ss)['демо'].phones,800);
  eq(byEmployee()[0].plan.phones,200);
  data[8]=400;
  eq(c.planMonthMerged_(ss)['демо'].phones,400);
  eq(byEmployee()[0].plan.phones,100);
  // The legacy name matcher may match a different location on the first word.
  eq(c.dlMonthPlanFor_(ss,'Демо Другой').phones,400);

}
for(const p of [68,74])for(const w of [32,56])downstream(p,w);
console.log('PASS '+(checks-initialChecks)+' downstream plan and hours assertions');
