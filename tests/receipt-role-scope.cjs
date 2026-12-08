const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname,'..');
const main = fs.readFileSync(path.join(root,'Code.gs'),'utf8');
const c = vm.createContext({console});
vm.runInContext(main,c);
const name = (roleTitle,name)=>({name,key:c.norm_(name),roleTitle,manager:/^РТТ|УТТ|ТМ$/.test(roleTitle)});
const tm = name('ТМ','Андреев Алексей Михайлович'), tmB = name('ТМ','Борисов Борис Иванович'),
  tmNone = name('ТМ','Иванов Семён Витальевич'), sameNameTm = name('ТМ','Борисов Павел Николаевич'),
  rtt = name('РТТ','Каменев Игорь Иванович'), rttB = name('РТТ','Киселёв Алексей Олегович'),
  utt = name('УТТ','Смирнова Вера Геннадьевна'), unbound = name('УТТ','Лебедева Анна Андреевна'),
  older = name('ПТТ','Петров Павел Алексеевич'), younger = name('СП','Петров Павел Иванович'),
  seller = name('ПТТ','Селезнёва Алина Олеговна');
const access = [tm,tmB,tmNone,sameNameTm,rtt,rttB,utt,unbound,older,younger,seller];
const A='КЗН Тестовая 10 БЛН', B='КЗН Тестовая 10 МТС', C='КЗН Лесная 20 БЛН',
  D='КЗН Октябрьская 13 БЛН', E='КЗН Заречная 8 БЛН', F='КЗН Новая 5 БЛН';
const primary=[
 ['Салон','Руководитель','РДО / ТМ / ВрИО ТМ / Партнер'],
 [A,rtt.name,'Андреев'],
 [B,rttB.name,tmB.name],
 [C,'','Борисов'], // фамилия неоднозначна; не выдавать обоим
 [D,'',''],
 [E,rtt.name,'Андреев'],[E,rttB.name,'Андреев'] // одинаковый уровень авторитетности, конфликт РТТ
];
const bind=[[A,utt.name],[F,rtt.name],[B,rtt.name],[C,tmB.name],[D,'Каменев']]; // чужая primary-строка сильнее fallback, одиночная фамилия РТТ не авторизует
const staff=[['ФИО','Салон'],[rtt.name,C],[rtt.name,B]];
const shops = c.attTaskShopBindings_(access,primary,bind,staff,[A,B,C,D,E,F]);
assert.deepEqual([...shops.allowed.get(tm.key)].sort(),[A,E].map(c.norm_).sort());
assert.deepEqual([...shops.allowed.get(tmB.key)],[c.norm_(B)]);
assert.equal(shops.allowed.has(sameNameTm.key),false);
assert.deepEqual([...shops.allowed.get(rtt.key)].sort(),[A,C,F].map(c.norm_).sort());
assert.deepEqual([...shops.allowed.get(rttB.key)],[c.norm_(B)]);
assert.deepEqual([...shops.allowed.get(utt.key)],[c.norm_(A)]);
assert.equal(shops.allowed.has(unbound.key),false);
const mk = (c,s,e,key={})=>Object.assign({c,g:'Телефоны и планшеты',n:'Смартфон тестовый',s,e,d:'02.12.2026',q:1,k:8000,h:11,mi:5,p:'Карта'},key);
const rows = [
 mk('a',A,older.name), mk('b',B,younger.name),
 mk('abbr-ambiguous',A,'Петров Павел'), mk('surname-only',A,'Петров'),
 mk('abbr-unique',B,'Селезнева Алина'), mk('exact-seller',A,seller.name),
 mk('out',D,seller.name), mk('brand-near',A+' ТЦ','Петров Павел'),
 mk('mixed',A,seller.name), mk('mixed',A.toLowerCase(),younger.name,{g:'Сим-карты',n:'SIM'})
];
const notices=[];
Object.assign(c,{ss_:()=>({}),sessionUser_:(_s,t,auth)=>{if(auth)auth.access=access;return {tm,tmB,tmNone,rtt,rttB,utt,unbound,older,younger,seller}[t]},
  readAccess_:()=>access,readAccessRaw_:()=>access,kpiShops_:()=>({[rtt.key]:[A]}),
  attTaskBindings_:()=>shops,salesRows_:()=>({rows}),attComAll_:()=>({}),notifyMany_:(_s,list)=>notices.push(...list),
  LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
  Utilities:{formatDate:()=> '06.12.2026 10:00'},cacheDrop_:()=>{}});
let written=[['header']];
c.receiptDashEnsureColumns_=()=>{};
c.attComSheet_=()=>({getDataRange:()=>({getDisplayValues:()=>written}),getLastRow:()=>written.length,
  getRange:()=>({setNumberFormat(){return this;},setValues(arr){written=written.concat(arr);}})});
const report = t=>c.attachReport_({token:t}), keys = t=>Array.from(report(t).taskChecks,c=>c.c).sort();
assert.deepEqual(keys('tm'),['a','abbr-ambiguous','exact-seller','surname-only']);
assert.deepEqual(keys('tmB'),['abbr-unique','b']);
assert.deepEqual(keys('tmNone'),[]);
assert.equal(report('tmNone').taskBound,false);
assert.ok(report('tmNone').checks.length > 0,'legacy calculation is unaffected; only Tasks dataset narrows');
const userTaskResponse=c.attTaskReport_({token:'tmNone'});
assert.equal(userTaskResponse.taskChecks.length,0);
for (const legacy of ['checks','tot','salon','comments']) assert.equal(Object.hasOwn(userTaskResponse,legacy),false,'Tasks response must not carry separate report data: '+legacy);
assert.deepEqual(Array.from(c.attTaskReport_({token:'tmB'}).taskChecks,c=>c.c).sort(),['abbr-unique','b']);

assert.deepEqual(keys('rtt'),keys('utt'));
assert.deepEqual(keys('rttB'),['abbr-unique','b']);
assert.deepEqual(keys('unbound'),[]);
assert.deepEqual(keys('older'),['a']);
assert.deepEqual(keys('younger'),['b']);
assert.deepEqual(keys('seller'),['abbr-unique','exact-seller','out']);
const target = report('seller').taskChecks.find(x=>x.c==='abbr-unique').id;
assert.equal(c.attComment_({token:'rtt',check:target,text:'Не моя точка'}).error,'forbidden');
assert.equal(c.attComment_({token:'seller',check:target,text:'Комментарий продавца',reason:'refuse'}).ok,true);
assert.deepEqual(notices.map(x=>x.to),[tmB.key]);
assert.equal(c.attConfirm_({token:'tm',check:target}).error,'forbidden');
assert.equal(c.attConfirm_({token:'tmNone',check:target}).error,'forbidden');
assert.equal(c.attConfirm_({token:'tmB',check:target}).comment.ok,true);
console.log('PASS receipt scope: exact assigned salons, no-binding deny, strict employee identity, confirmation and notification recipient');
