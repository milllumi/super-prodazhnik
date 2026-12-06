const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const root=process.argv[2]||'.';
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const be=vm.createContext({});vm.runInContext(read('Code.gs'),be);
const employee={key:'петров андрей',name:'Петров Андрей',roleTitle:'ПТТ',manager:false};
const tm={key:'тм демо',name:'ТМ Демо',roleTitle:'ТМ',manager:true};
const other={key:'другой пётр',name:'Другой Пётр',roleTitle:'СП',manager:false};
const base=[
  {id:'old',key:tm.key,role:'ТМ',fio:' Петров Андрей ',score:82,answers:{'1':1},tt:'Салон A',date:'01.12.2026',scen:'Продажа',img:'fixture',comment:'note'},
  {id:'new',key:tm.key,role:'ТМ',targetKey:employee.key,fio:employee.name,score:72,tt:'Салон B',date:'06.12.2026',scen:'Обслуживание'},
  {id:'short',key:tm.key,role:'ТМ',fio:'Петров',tt:'Салон A',date:'06.12.2026'},
  {id:'not-his',key:tm.key,role:'ТМ',targetKey:other.key,fio:employee.name,tt:'Салон A',date:'06.12.2026'}
];
let people=[employee,tm,other];
Object.assign(be,{ss_:()=>({}),sessionUser_:(_,t)=>t==='seller'?employee:t==='tm'?tm:null,readAccessRaw_:()=>people,manualVmrAll_:()=>base});
const get=(token,statsOnly=false)=>be.vmrManualGet_({token,statsOnly});
const ids=x=>Array.from(x,r=>r.id);
assert.deepEqual(ids(get('seller').items),['old','new']);
assert.equal(get('seller').items[0].received,true);
assert.equal(get('seller').items[0].img,'fixture');
const compact=get('seller',true).items[0];
assert.equal(compact.score,82);
assert.equal(compact.answers['1'],1);
assert.ok(!('img' in compact) && !('comment' in compact) && !('targetKey' in compact));
people=people.concat({key:'совпадение',name:employee.name});
assert.deepEqual(ids(get('seller').items),['new'],'ambiguous historical identity is not inferred');
assert.equal(get('tm').items.length,4);
assert.equal(be.manualVmrStoredScore_(''),null);
assert.equal(be.manualVmrStoredScore_('ошибка'),null);
assert.equal(be.manualVmrStoredScore_('0'),0);
assert.equal(be.manualVmrStoredScore_('86,5%'),86.5);
const rtt={key:'ртт тест',name:'РТТ Тест',roleTitle:'РТТ',manager:true};
const utt={key:'утт тест',name:'УТТ Тест',roleTitle:'УТТ',manager:true};
people=people.concat(rtt,utt);
Object.assign(be,{sessionUser_:(_,t)=>t==='rtt'?rtt:null,kpiShops_:()=>({'ртт тест':['Зорге 75 БЛН'],'утт тест':['Зорге 75 МТС']}),
  tmReportRaw_:()=>({grid:[['ТТ','Оценка','ФИО сотрудника'],['Зорге 75 БЛН','90','Петров Андрей'],['Зорге 75 МТС','85','Петров Андрей'],['Зорге 75','80','Петров Андрей']]})});
assert.deepEqual(Array.from(be.vmrMine_({token:'rtt'}).grid,row=>row[0]),['ТТ','Зорге 75 БЛН']);


const html=read('index.html'), ctx=vm.createContext({REV_LOW:80,esc:String,vmrMonthLabel:String});
const cut=(a,b)=>{const start=html.indexOf(a),end=html.indexOf(b,start);assert.ok(start>=0&&end>start);return html.slice(start,end);};
vm.runInContext(cut('const mvDateKey =','const mvOwnToday')+
  cut('const emptyTaskVmrFilter =','function tasksCounts()')+cut('function wpVmrSelection(','async function wpVmrControls('),ctx);
const filter=(f)=>ids(ctx.filterTaskVmrHistory(base.slice(0,2),f));
assert.deepEqual(filter({from:'2026-12-01',to:'2026-12-01'}),['old']);
assert.deepEqual(filter({salon:'Салон B',scenario:'Обслуживание',score:'low'}),['new']);
assert.deepEqual(filter({salon:'Салон A',score:'low'}),[]);
assert.match(ctx.taskVmrHistoryFilters(base,{},false),/Фильтры ручных замеров/);
assert.doesNotMatch(ctx.taskVmrHistoryFilters(base,{},false),/data-vmr-filter="employee"/);
assert.match(ctx.taskVmrHistoryFilters(base,{},true),/data-vmr-filter="employee"/);
const pulse=base.slice(0,2).map((r,i)=>({...r,d:i?r.date:'01.12.2025',month:i?'2026-12':'2025-12',source:i?'manual':'official'}));
assert.deepEqual(ids(ctx.wpVmrSelection(pulse,{}).rows),['new'],'same month in different years not combined by default');
assert.deepEqual(ids(ctx.wpVmrSelection(pulse,{from:'2026-12-01',to:'2026-12-06',source:'manual'}).rows),['new']);
assert.deepEqual(ids(ctx.wpVmrSelection(pulse,{scenario:'Продажа',source:'manual'}).rows),[]);
console.log('PASS recipient visibility & historical identity, compact statistics, period/salon/scenario/score filters');
