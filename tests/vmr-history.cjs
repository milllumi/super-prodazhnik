const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = process.argv[2] || '.';
const read = f=>fs.readFileSync(path.join(root,f),'utf8');
const backend = vm.createContext({});
vm.runInContext(read('Code.gs'),backend);
const people={
  tm:{key:'тм тест',roleTitle:'ТМ',manager:true},
  rtt:{key:'ртт тест',roleTitle:'РТТ',manager:true},
  utt:{key:'утт тест',roleTitle:'УТТ',manager:true},
  employee:{key:'птт тест',roleTitle:'ПТТ',manager:false},
  other:{key:'сп тест',roleTitle:'СП',manager:false}
};
const assignments={'ртт тест':['Зорге 75 БЛН'],'утт тест':['Зорге 75 МТС']};
const records=[
  {id:'a',key:'тм тест',targetKey:'птт тест',tt:'Зорге 75 БЛН'},
  {id:'b',key:'утт тест',tt:'Зорге 75 МТС'},
  {id:'c',key:'ртт тест',tt:'Старая точка'},
  {id:'d',key:'тм тест',tt:'вне зоны'},
  {id:'e',key:'тм тест',tt:'Зорге 75'}
];
const notifRows=[
  ['note','2099-12-01T10:00:00.000Z','птт тест','vmr','новый','откройте','vmr_manual:a'],
  ['other','2099-12-01T10:00:00.000Z','сп тест','vmr','чужой','откройте','vmr_manual:d']
];
Object.assign(backend,{
  ss_:()=>({}),sessionUser_:(_,token)=>people[token],
  readAccessRaw_:()=>Object.values(people),kpiShops_:()=>assignments,
  manualVmrAll_:()=>records,cached_:()=>notifRows
});
const get = token=>backend.vmrManualGet_({token});
const ids = result=>Array.from(result.items,r=>r.id);
assert.deepEqual(ids(get('tm')),['a','b','c','d','e']);
assert.deepEqual(ids(get('rtt')),['a','c']);
assert.deepEqual(ids(get('utt')),['b']);
assert.deepEqual(ids(get('employee')),['a']);
assert.deepEqual(ids(get('other')),[]);
assert.equal(get('unknown').error,'auth');
assert.equal(get('employee').items[0].received,true);
assert.equal('targetKey' in get('employee').items[0],false);
assert.equal(get('rtt').items[1].mine,true);
assert.equal(get('rtt').items[0].inSalon,true);
const notifications=Array.from(backend.notifList_({token:'employee'}).items);
assert.equal(notifications.length,1);
assert.equal(notifications[0].tab,'vmr');
assert.equal(notifications[0].manualId,'a');

const source=read('index.html');
const cut=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
const frontend=vm.createContext({});
vm.runInContext(cut('const mvUserKey =','function showTaskVmrList(')+cut('function manualNotifId(','function openNotifTarget('),frontend);
const scopes=(feed,role,login)=>Array.from(frontend.taskVmrScopes(feed,role,login),r=>[r[0],Array.from(r[2],i=>i.id)]);
assert.deepEqual(scopes(get('tm'),'manager','тм тест'),[['all',['a','b','c','d','e']],['mine',['a','d','e']]]);
assert.deepEqual(scopes(get('rtt'),'manager','ртт тест'),[['assigned',['a']],['mine',['c']]]);
assert.deepEqual(scopes(get('employee'),'seller','птт тест'),[['received',['a']]]);
assert.deepEqual(scopes({tm:true,items:[records[0]]},'manager','ТМ Тест'),[['all',['a']],['mine',['a']]]);
assert.equal(frontend.manualNotifId(notifications[0]),'a');
assert.equal(frontend.manualNotifId({kind:'vmr',tab:'vmr'}),'');
assert.equal(frontend.manualNotifId({kind:'vmr',manualId:'unrelated/path'}),'');
assert.equal(frontend.manualNotifId({kind:'other',manualId:'a'}),'');
console.log('PASS Manual VMR history: role/assignment boundaries, historical author, recipient, old frontend fallback and controlled detail IDs');
