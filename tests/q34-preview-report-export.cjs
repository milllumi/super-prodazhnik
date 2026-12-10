'use strict';
const assert=require('node:assert/strict'),R=require('../q34-preview-report-export.js'),E=require('../q34-preview-export.js');
function exercise(R,eq){
 const base={productionReady:false,period:'2026-12',profile:{name:'Демо',role:'СП'},work:{hours:100,mainHours:100,salonCount:1},shops:[{name:'Демо салон',code:'001',brand:'блн'}],salesBonusEstimate:0};
 let p=R.project('personal',base);eq(p.chart,null);eq(p.table.rows.find(r=>r[2]==='Предварительный бонус')[3],0);eq(p.table.rows.find(r=>r[2]==='Код')[3],'001');
 eq(R.project('personal',{...base,productionReady:true}),null);eq(R.project('avatarAdmin',base),null);eq(R.supported('news'),false);
 p=R.project('motivation',{...base,motivation:{role:'СП',additional:{budget:6000,confirmedSubtotal:1000,upper:6000,earned:null,dovPct:90,rows:[{label:'ДОВ',budget:1000,earned:1000,status:'passed'}]}}});
 eq(p.table.rows.find(r=>r[2]==='Бюджет')[3],6000);eq(p.table.rows.find(r=>r[2]==='Итог')[3],null);eq(p.table.rows.some(r=>r[3]==='Выполнено'),true);
 p=R.project('tmRating',{...base,selected:'sim',nominations:[{id:'sim',tab:'Сим',basis:'SIM',unit:'count',rows:[{name:'Демо',place:1,score:7,avatar:'PRIVATE'}]},{id:'all',rows:[{name:'Не выбран'}]}]});
 eq(p.table.rows[1],[ 'Рейтинг','Демо','Показатель',7,'шт.']);eq(JSON.stringify(p).includes('PRIVATE'),false);eq(JSON.stringify(p).includes('Не выбран'),false);
 p=R.project('vmrManual',{...base,rows:[{date:'2026-12-01',shop:'Демо салон',author:'Демо',score:107,answers:{'1':0,'2':null},ref:'PRIVATE'}]});
 eq(p.context.some(x=>x.includes('не входят в бонус')),true);eq(p.table.rows.find(r=>r[2]==='1')[3],0);eq(p.table.rows.find(r=>r[2]==='2')[3],null);eq(JSON.stringify(p).includes('PRIVATE'),false);
 p=R.project('receiptTasks',{...base,total:1,page:1,pages:1,rows:[{date:'2026-12-01',shop:'Демо',employee:'Демо',type:'key',reviewStatus:'review',ref:'SECRET',revision:'SECRET',review:{reasonLabel:'Забыл про акцию',comment:'Демо',decision:null}}],repeated:{confirmed:0,employees:[]}});
 eq(p.table.rows.find(r=>r[2]==='Подтверждено')[3],0);eq(JSON.stringify(p).includes('SECRET'),false);eq(p.table.rows.find(r=>r[2]==='Решение')[3],null);
 return p;
}
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++;};const p=exercise(R,eq),bytes=Buffer.from(E.workbook(p));eq(bytes.includes(Buffer.from('sheet2.xml')),false);eq(bytes.includes(Buffer.from('name="Таблица"')),true);eq(bytes.includes(Buffer.from('<v>0</v>')),true);eq(E.text(p).includes('Нет данных'),true);eq(E.text(p).includes('SECRET'),false);console.log('PASS '+n+' Q34 preview report export assertions');
