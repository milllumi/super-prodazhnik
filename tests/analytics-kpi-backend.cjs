const vm=require('node:vm'), fs=require('node:fs'), path=require('node:path');
const ctx={require,console};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','Code.gs'),'utf8'),ctx);
vm.runInContext(`
const assert = require('node:assert/strict');
const name = 'КЗН Ильича 21/8 БЛН (Юдино)', other = 'Другой салон';
const g = Array.from({length:61}, ()=>Array(24).fill(''));
g[0][0]=46363; g[2][1]='Телефоны';g[2][2]='план на день';g[2][3]='Услуги';g[2][4]='план на день';g[3][0]=other;g[3][1]=100;
g[30][0]=46357;g[30][2]=.04;g[36][0]=46363;g[36][2]=.193;
let marker=46357, kpiMarker=46357, asOf=46363, rawRows=[], source = {year:2026,month:12,maxDay:8,salonsAll:{[name]:1,[other]:1},cards:{phones:{[name]:{2:10,7:9.3,8:500},[other]:{7:99}}}};
const plan=[['Регион','Салон','Телефоны','Услуги','Страховки'], [null,name,100,0,''],[null,other,900,20,20]];
const sheets={'Цели':{getRange:()=>({getValues:()=>g})},'Факт продаж':{getRange:()=>({getValue:()=>asOf})},'План':{getRange:()=>({getValue:()=>marker}),getDataRange:()=>({getValues:()=>plan})}};
const Utilities={formatDate:(dt,tz,fmt)=>{assert.equal(tz,'Europe/Moscow');assert.equal(fmt,'dd.MM.yyyy');return dt.toISOString().slice(0,10).split('-').reverse().join('.');}};
const kb = {getSpreadsheetTimeZone:()=> 'Europe/Moscow', getSheets:()=>[{getName:()=> 'План',getRange:()=>({getValue:()=>kpiMarker})}]};
const ss = {getSpreadsheetTimeZone:()=> 'Europe/Moscow',getSheets:()=>Object.keys(sheets).map(n=>({...sheets[n],getName:()=>n}))};
const val=()=>analyticsForecast_(ss,[name],[{name,dirs:[{key:'phones'},{key:'serv'},{key:'ins'}]},{name:other,dirs:[{key:'phones'}]}]);
kpiBook_=()=>kb;
salesModel_=()=>source;
salesRows_=()=>({rows:rawRows});
let r=val(); assert.equal(r.period,'2026-12');assert.equal(r.fraction,.193);assert.equal(r.weights[6],.193);assert.equal(r.asOf,'07.12.2026');
assert.deepEqual(analyticsForecast_(ss,[],[{name,dirs:[{key:'phones'}]}]).shops,[]);
assert.deepEqual(analyticsForecast_(ss,[name.toUpperCase(),name],[{name,dirs:[{key:'phones'}]}]).shops,[]);
assert.deepEqual(analyticsForecast_(ss,[name],[{name:name+' другое отделение',dirs:[{key:'phones'}]}]).shops,[]);
assert.equal(r.shops.length,1);assert.deepEqual(r.shops[0].plans,{phones:100,serv:0});assert.deepEqual(r.shops[0].facts,{phones:19.3});
assert.equal(r.shops[0].facts.phones/(r.shops[0].plans.phones*r.fraction),1);
g[4][0]=name;g[4][1]=200; assert.deepEqual(val().shops[0].plans,{phones:200});g[5][0]=name;assert.deepEqual(val().shops[0].plans,{});g[4][0]=g[5][0]='';
marker=new Date(Date.UTC(2026,11,1));assert.deepEqual(val().shops[0].plans,{phones:100,serv:0});
marker='1.12';assert.deepEqual(val().shops[0].plans,{});
marker='01.12.2025';assert.deepEqual(val().shops[0].plans,{});
marker='01.12.2026';source.cards.phones[name]={7:0};assert.deepEqual(val().shops[0].facts,{phones:0});
source.cards.phones[name]={8:12};assert.deepEqual(val().shops[0].facts,{});
plan.push([null,name,100,15]);assert.deepEqual(val().shops[0].plans,{});plan.pop();
asOf='07.11.2026';assert.equal(val().issue,'source_period_mismatch');assert.deepEqual(val().shops,[]);
asOf=46363;source.month=11;assert.equal(val().issue,'sales_period_missing');
rawRows=[{d:'07.12.2026',s:name,k:19.3,q:1,n:'Смартфон',g:'Телефоны и планшеты',tm:'Миллер'}];
assert.deepEqual(val().shops[0].facts,{phones:19.3});
rawRows=[]; source.month=12;
kpiMarker='01.11.2026';assert.equal(val().period,'2026-11');assert.equal(val().issue,'source_period_mismatch');
kpiMarker='1.12';assert.equal(val().issue,'kpi_period_missing');kpiMarker=46357;
g[36][2]=0;assert.equal(val().issue,'fraction_zero');g[36][2]='';assert.equal(val().issue,'fraction_missing');
// RDO header variants: preserve exact forecast ratios, never infer authority from a header.
const oldRdo=['ТМ','','Оператор','Код ТТ','Название ТТ','% прогноз','Факт'];
const newRdo=['','','','','Салоны','','Прогноз GI','% прогноз','Прогноз %','Факт'];
for(const head of [oldRdo,newRdo]){
 const isForecast=head.map(x=>/%.*прогноз|прогноз.*%/i.test(x));
 const shown=[head,head.map((_,i)=>isForecast[i]?'100%':'100')];
 const raw=[head,head.map((_,i)=>isForecast[i]?.9999:100)];
 const out=tmRawForecastCells_({getValues:()=>raw},shown);
 assert.deepEqual(out[1],raw[1].map((n,i)=>isForecast[i]?n:'100'));
 assert.deepEqual(out[0],head);
}
for(const head of [[newRdo,newRdo],[['Салоны','% прогноз']],[oldRdo,newRdo]]){
 const shown=[...head,['100%']];let reads=0;
 assert.deepEqual(tmRawForecastCells_({getValues:()=>{reads++;return []}},shown),shown);
 assert.equal(reads,0);
}
const shownRdo=[newRdo,['','','','','Демо','','','100%','#N/A','100%']];
const rawRdo=[newRdo,['','','','','Демо','','',1.00001,0,1.3]];
assert.deepEqual(tmRawForecastCells_({getValues:()=>rawRdo},shownRdo)[1],['','','','','Демо','','',1.00001,'#N/A','100%']);
console.log('analytics forecast fixture tests passed');
`,ctx,{filename:'forecast-fixture'});
