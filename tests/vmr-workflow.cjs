const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname,'..');
const read = f=>fs.readFileSync(path.join(root,f),'utf8');

const backend=vm.createContext({});
vm.runInContext(read('Code.gs'),backend);
const tm={name:'Мастер Тест',key:'мастер тест',roleTitle:'ТМ',manager:true};
const rtt={name:'Первый Руководитель',key:'первый руководитель',roleTitle:'РТТ',manager:true};
const utt={name:'Вторая Руководитель',key:'вторая руководитель',roleTitle:'УТТ',manager:true};
const seller={name:'Сотрудник Тестовый',key:'сотрудник тестовый',roleTitle:'ПТТ',manager:false};
const other={name:'Другой Сотрудник',key:'другой сотрудник',roleTitle:'ПТТ',manager:false};
const people={tm,rtt,utt,seller,other};
const assignments={[rtt.key]:['Зорге 75 БЛН'],[utt.key]:['Зорге 75 МТС']};
const manual=[
  {id:'m1',score:76,tt:'Зорге 75 БЛН',date:'06.10.2026',targetKey:seller.key,fio:seller.name,answers:{'1':0,'2':1,'6.3':0}},
  {id:'pass',score:80,tt:'Зорге 75 БЛН',date:'06.10.2026',targetKey:seller.key,fio:seller.name,answers:{'1':0}},
  {id:'no-target',score:1,tt:'Зорге 75 БЛН',date:'06.10.2026',key:rtt.key,role:'РТТ',answers:{'1':0}},
  {id:'ambiguous-salon',score:1,tt:'Зорге 75',date:'06.10.2026',targetKey:seller.key,answers:{'1':0}},
  {id:'old',score:95,tt:'Зорге 75 БЛН',date:'07.10.2026',targetKey:seller.key,answers:{'1':1}},
  {id:'follow-up',score:95,tt:'Зорге 75 БЛН',date:'07.12.2099',targetKey:seller.key,answers:{'1':1}},
  {id:'wrong-salon',score:40,tt:'Зорге 75 МТС',date:'02.12.2099',targetKey:seller.key,answers:{'1':0}},
  {id:'wrong-seller',score:20,tt:'Зорге 75 БЛН',date:'03.12.2099',targetKey:other.key,answers:{'1':0}}
];
const rep={grid:[['ТТ','Дата проверки','ФИО сотрудника','Сценарий','1. Приветствие','2. Выявление потребности','Оценка'],
  ['Зорге 75 БЛН','10.11.2026',seller.name,'Продажа','1','0','79,99%'],
  ['Зорге 75 БЛН','09.12.2099',seller.name,'Продажа','1','1','100%']]};
let sh, uu=0, access=Object.values(people), lockDepth=0, flushed=0;
const cells=[];
const ss={
  getSheetByName:n=>sh,
  insertSheet:n=>(sh={
    name:n,getLastRow:()=>cells.length,
    getRange:(row,col,n)=>({setValue:v=>{cells[row-1]=[v];},getDisplayValues:()=>cells.slice(row-1,row-1+n)}),
    setFrozenRows:()=>{}
  })
};
Object.assign(backend,{
  ss_:()=>ss,sessionUser_:(_,token)=>people[token],readAccessRaw_:()=>access,kpiShops_:()=>assignments,
  manualVmrAll_:()=>manual,vmrReport_:()=>rep,
  LockService:{getScriptLock:()=>({waitLock:()=>{lockDepth++;},releaseLock:()=>{lockDepth--}})},
  ContentService:{MimeType:{JSON:'json'},createTextOutput:t=>({setMimeType:()=>({getContent:()=>t})})},
  SpreadsheetApp:{flush:()=>{assert.equal(lockDepth,1);flushed++;}},
  Utilities:{getUuid:()=>String(++uu),formatDate:()=>'2099-12-01'}
});
const review=id=>({source:'manual',id});
const assign=(token,id,criterion='1',text='Отработать приветствие на планёрке')=>backend.vmrCoachAssign_({token,review:review(id),criterion,text});
const get=(token,id)=>backend.vmrCoachGet_({token,...(id?{review:review(id)}:{})});
assert.equal(get('unknown').error,'auth');
assert.equal(assign('seller','m1').error,'forbidden');
assert.equal(assign('utt','m1').error,'bad_review');
assert.equal(assign('rtt','ambiguous-salon').error,'bad_review');
assert.equal(assign('rtt','no-target').error,'bad_review');
assert.equal(assign('rtt','m1','2').error,'bad_criterion');
assert.equal(assign('rtt','m1','6.3').error,'bad_criterion');
assert.equal(assign('tm','pass').error,'bad_criterion');
assert.equal(get('rtt','m1').canAssign,true);
assert.equal(get('utt','m1').canAssign,false);
assert.equal(get('seller','m1').canAssign,false);
assert.deepEqual(Array.from(get('rtt','m1').criteria),['1']);
assert.equal(assign('rtt','m1').ok,true);
assert.equal(assign('rtt','m1').ok,true);
assert.equal(assign('rtt','m1','1','Другой текст').error,'already_assigned');
assert.equal(sh.name,'Действия по ВМР');
assert.equal(cells.length,2);
assert.equal(flushed,1);
assert.equal(lockDepth,0);
assert.equal(get('rtt').items.length,1);
assert.equal(get('tm').items.length,1);
assert.equal(get('seller').items.length,1);
assert.equal(get('other').items.length,0);
assert.equal(get('utt').items.length,0);
assert.equal(get('seller').items[0].next.score,95);
assert.equal(get('seller').items[0].next.criterionAnswer,1);
assert.equal(get('seller').items[0].next.date,'2099-12-07');
assert.equal('target' in get('seller').items[0],false);
assert.equal('by' in get('seller').items[0],false);
const request = body => JSON.parse(backend.doPost({postData:{contents:JSON.stringify(body)}}).getContent());
assert.equal(request({token:'seller',action:'vmr_coach_get'}).items.length,1);
assert.equal(request({token:'seller',action:'vmr_coach_assign'}).error,'forbidden');
const official={source:'official',tt:'Зорге 75 БЛН',date:'10.11.2026',fio:seller.name,scen:'Продажа',score:79.99};
const assignOfficial=x=>backend.vmrCoachAssign_({token:'tm',review:x,criterion:'2',text:'Отработать вопросы по задаче клиента'});
assert.equal(assignOfficial({...official,score:1}).error,'bad_review');
access=[...access,{...seller}];
assert.equal(assignOfficial(official).error,'bad_review');
assert.equal(get('seller').error,'auth');
access=Object.values(people);
assert.equal(assignOfficial(official).ok,true);
assert.equal(get('seller').items[0].next.source,'manual');
assert.equal(get('seller').items[0].next.criterionAnswer,null);
manual.push({...manual[5],id:'follow-up-2',score:50});
assert.equal(get('seller','m1').items[0].next.ambiguous,true);
assert.equal(get('seller','m1').items[0].next.score,undefined);
assert.equal(backend.vmrCoachCheckDate_('31.02.2026'),'');
assert.equal(new Date(backend.vmrCoachManualTimestamp_('01.12.2099 18:07')).toISOString(),'2099-12-01T15:07:00.000Z');
assert.ok(Number.isNaN(backend.vmrCoachManualTimestamp_('01.12.2099 25:07')));
console.log('PASS coaching: authorization, exact participant, assigned salons, 80% boundary, recorded failure, persisted assignment, idempotency, scoped follow-up and ambiguous reviews');

const front=vm.createContext({});
vm.runInContext(read('vmr-workflow.js'),front);
const explanation=vm.runInContext(`VMRWorkflow.explain(
 [{source:'official',dt:new Date('2026-03-15'),cr:{'1':0}},{source:'manual',dt:null,cr:{'1':1}}],
 [['1','Приветствие']], 'Март 2026', {official:{loaded:true,at:'2026-03-31T12:09:00Z'},manual:{loaded:true}}
)`,front);
assert.match(explanation,/Март 2026/);
assert.match(explanation,/15\.03\.2026/);
assert.match(explanation,/Без даты: 1/);
assert.match(explanation,/ММБ: 1 из выборки; снимок прочитан .*15:09 МСК/u);
assert.match(explanation,/Ручные замеры: 1 из выборки; время чтения неизвестно/u);
assert.match(explanation,/не выполнено в 1 из 2/);
assert.match(vm.runInContext("VMRWorkflow.explain([], [], 'Всё', {})",front),/Это не 0%/);
console.log('PASS metric explanation: actual snapshot read timestamp, missing metadata, period, counts and criterion denominators');
