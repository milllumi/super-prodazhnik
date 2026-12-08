const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = process.argv[2] || '.';
const read = f => fs.readFileSync(path.join(root,f),'utf8');

const day = '06.12.2026', shop = 'Тестовый салон А', shopB = 'Тестовый салон Б';
const req = (fio, comment, extra={}) => ({action:'vmr_manual_save', token:'tm', date:day, tt:shop, fio, comment, answers:{'1':1,'2':0}, ...extra});
const personA = 'Петров Семён', personB = 'Иванова Анна', personC = 'Сидоров Антон';
const shopC = 'Тестовый салон В';
const img = 'data:image/png;base64,AAAA';

function backend() {
  const users = {
    tm: {roleTitle:'ТМ', manager:true, key:'test-tm', name:'Тестовый ТМ'},
    manager: {roleTitle:'РТТ', manager:true, key:'test-manager', name:'Тестовый РТТ'},
    utt: {roleTitle:'УТТ', manager:true, key:'test-utt', name:'Тестовый УТТ'},
    other: {roleTitle:'ПТТ', manager:false, key:'сидоров антон', name:personC},
    seller: {roleTitle:'ПТТ', manager:false, key:'петров семен', name:personA}
  };
  const notices = [], rows = [['header']];
  let held = false, seq = 0;
  const sheet = {
    getDataRange: () => ({ getDisplayValues: () => rows.map(row=>row.map(String)) }),
    getLastRow: () => rows.length,
    getRange(row, start, n, cols) { assert.equal(held,true); if (row === 1 && start === 11) return {setValue:v=>{ rows[0][10]=v; }}; assert.equal(start,1); assert.equal(n,1); return {
      setNumberFormat(format) { assert.equal(format,'@'); return this; },
      setValues(values) { assert.equal(values[0].length,cols); rows[row-1]=values[0].slice(); }
    }; }
  };
  const mocks = {
    ss_:()=>({getSheetByName:name=>name==='ВМР: очередь сводок'?{getLastRow:()=>1,getRange:()=>({setNumberFormat(){return this;},setValues(){}})}:sheet}),
    sessionUser_:(_,token)=>users[token],
    kpiShops_:()=>({'test-manager':[shop], 'test-utt':[shopB]}),
    readSalonSheet_:()=>({salons:{[shop]:{},[shopB]:{},[shopC]:{}}}),
    readAccess_:()=>Object.values(users),
    readAccessRaw_:()=>Object.values(users),
    findUser_:(_,fio)=>fio===personA?{status:'ok',user:users.seller}:{status:'none'},
    cached_:(_key,_ttl,fn)=>fn(), cacheDrop_:()=>{},
    manualVmrDigestNoteId_:(type,key,id)=>JSON.stringify([type,key,id]),
    notifyManualVmrOnce_:(_,items)=>items.forEach(n=>{if (!notices.some(old=>old.id===n.id)) notices.push(n);}),
    ContentService:{MimeType:{JSON:'json'},createTextOutput:t=>({setMimeType:()=>t})},
    Utilities:{formatDate:()=>day+' 10:00',getUuid:()=>String(++seq).padStart(8,'0')+'-uuid'},
    SpreadsheetApp:{flush(){assert.equal(held,true);}},
    LockService:{getScriptLock:()=>({waitLock(){assert.equal(held,false);held=true;},releaseLock(){held=false;}})}
  };
  const context=vm.createContext({});
  vm.runInContext(read('Code.gs'),context,{filename:'Code.gs'});
  Object.assign(context,mocks);
  return {api:body=>JSON.parse(context.doPost({postData:{contents:JSON.stringify(body)}})),rows,notices};
}
function demo() {
  const source = read('index.html');
  for(const [,body] of source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) if(body.trim()) new vm.Script(body);
  const names=['demoApi','demoManualKey','demoManualMake','demoManualAll','demoManualGet','demoManualSave','demoManualNotices'];
  const functions = names.map(name => {
    const match = source.match(new RegExp('^function '+name+'\\([^\\n]*?\\)\\{[\\s\\S]*?^}', 'm'));
    assert.ok(match,name);
    return match[0];
  }).join('\n');
  const storage=new Map([['demoName','Тестовый ТМ']]);
  let isTm=true;
  const context=vm.createContext({store:storage,DEMO_TM:()=>isTm,demoManualSeed:()=>[],MV_CR:[['1'],['2']],MV_SCORED:['1','2'],MV_BONUS_K:'12'});
  vm.runInContext(functions,context,{filename:'index.html#demo'});
  return {api: async body=>JSON.parse(JSON.stringify(await context.demoApi(body))),manager(){isTm=false;storage.set('demoName','Тестовый РТТ');}};
}
async function common(api) {
  const save = async body=>{const r=await api(body); assert.equal(r.ok,true,JSON.stringify(r)); return r.item;};
  const get = async (token='tm')=>(await api({action:'vmr_manual_get',token})).items;
  const first = await save(req(personA,'Первый замер',{img}));
  const second = await save(req(personB,'Второй замер'));
  assert.equal((await get()).length,2,'two employees on the same day must not overwrite');
  assert.notEqual(first.id,second.id);
  assert.equal((await get()).find(r=>r.fio===personA).img,img);
  const updated=await save(req('  петров   семен  ','Исправленный замер'));
  assert.equal(updated.id,first.id);
  const two = await get();
  assert.equal(two.length,2,'same employee, same salon and date updates one record');
  assert.equal(two.find(r=>r.fio===personB).comment,'Второй замер');
  assert.equal(two.find(r=>r.fio!==personB).comment,'Исправленный замер');
  await save(req(personA,'Другой салон',{tt:shopB}));
  await save(req(personA,'Другой день',{date:'07.12.2026'}));
  const four=await get();
  assert.equal(four.length,4);
  assert.equal(new Set(four.map(r=>r.id)).size,4);
  assert.equal((await api(req('','Нет сотрудника'))).error,'bad_target');
  const date='09.12.2026', requestId='0123456789abcdef0123456789abcdef', secondId='0123456789abcdef0123456789abcdee';
  const original=await save(req(personA,'Первоначальный замер',{date,requestId}));
  const newer=await save(req(personA,'Замер отредактирован после отправки',{date,requestId:secondId}));
  assert.equal(original.id,newer.id);
  const retry=await api(req(personA,'Первоначальный замер',{date,requestId}));
  assert.equal(retry.ok,true);
  assert.equal(retry.duplicate,true);
  assert.equal((await get()).find(r=>r.id===original.id).comment,'Замер отредактирован после отправки');
  assert.equal((await api(req(personA,'Ломаный ключ замера',{date,requestId:'invalid'}))).error,'bad_request');
}
(async()=>{
  const b=backend();
  await common(b.api);
  const items = token=>b.api({action:'vmr_manual_get',token}).items;
  assert.equal(items('tm').every(r=>r.mine),true);
  assert.equal(items('manager').every(r=>r.inSalon),true);
  assert.equal(items('seller').length,4);
  assert.equal(items('seller').every(r=>r.received && !r.mine && !('targetKey' in r)),true);
  const notified=b.notices.length;
  assert.equal(b.api(req(personA,'Первоначальный замер',{date:'09.12.2026',requestId:'0123456789abcdef0123456789abcdef'})).duplicate,true);
  assert.equal(b.notices.length,notified);

  assert.equal(b.api(req(personA,'Другой день',{date:'07.12.2026'})).ok,true);
  assert.equal(b.notices.length,notified);
  assert.equal(b.notices.some(n=>n.to==='test-tm'),false);
  assert.equal(b.notices.some(n=>n.to==='test-manager' && /^vmr_manual:[\w-]+$/.test(n.tab)),true);

  assert.equal(b.rows[0][10],'Картинка');
  const before = b.rows.length;
  assert.equal(b.api(req(personA,'Неверный день',{date:'31.02.2026'})).error,'bad_date');
  assert.equal(b.api(req(personA,'Превышен размер',{img:'data:image/jpeg;base64,'+'AAAA'.repeat(12000)})).error,'bad_image');
  assert.equal(b.api(req(personA,'Отсутствует салон',{tt:''})).error,'bad_target');
  assert.equal(b.rows.length,before);
  assert.equal(b.api(req(personA,'Нет прав',{token:'seller'})).error,'forbidden');
  assert.equal(b.api(req(personA,'Нет входа',{token:'unknown'})).error,'auth');
  assert.equal(b.api(req('', 'Неизвестный салон',{token:'manager',tt:'Несуществующий ТТ'})).error,'bad_target');
  for(const comment of ['Отчёт руководителя','Исправленный отчёт руководителя']) assert.equal(b.api(req('',comment,{token:'manager'})).ok,true);
  const mine = b.api({action:'vmr_manual_get',token:'manager'}).items;
  assert.equal(mine.filter(r=>r.key==='test-manager').length,1);
  assert.equal(mine.find(r=>r.key==='test-manager').comment,'Исправленный отчёт руководителя');
  assert.ok(mine.every(r=>r.tt===shop));
  assert.equal(b.api(req('', 'Замер другого сотрудника',{token:'manager',date:'09.12.2026',requestId:'0123456789abcdef0123456789abcdef'})).duplicate,undefined);
  assert.ok(b.notices.some(n=>n.to==='петров семен'));
  // Каталог отправки и доступ к самим анкетам различаются.
  const managerView=b.api({action:'vmr_manual_get',token:'manager'});
  assert.deepEqual(new Set(managerView.sendTargets.salons),new Set([shop,shopB,shopC]));
  assert.ok(managerView.sendTargets.employees.includes(personC));
  assert.equal(b.api({action:'vmr_manual_get',token:'seller'}).sendTargets,undefined);
  assert.equal(b.api({action:'vmr_manual_get',token:'manager',statsOnly:true}).sendTargets,undefined);
  const remote1=b.api(req(personA,'РТТ в чужой точке',{token:'manager',tt:shopB}));
  const remote2=b.api(req(personC,'РТТ проверил ещё сотрудника',{token:'manager',tt:shopB}));
  const remote3=b.api(req(personA,'Замер в салоне без привязки',{token:'manager',tt:shopC}));
  const unboundOut=b.api(req(personC,'УТТ в точке РТТ',{token:'utt',tt:shop}));
  const salonOnly=b.api(req('','Салон целиком вне привязки',{token:'utt',tt:shopC}));
  assert.equal(salonOnly.ok,true);
  assert.equal(salonOnly.item.fio,'');
  assert.equal(items('manager').some(r=>r.id===salonOnly.item.id),false);
  assert.ok(items('utt').some(r=>r.id===salonOnly.item.id && r.mine && !r.inSalon));

  for(const entry of [remote1,remote2,remote3,unboundOut]) assert.equal(entry.ok,true,JSON.stringify(entry));
  assert.equal(new Set([remote1,remote2,remote3,unboundOut].map(r=>r.item.id)).size,4);
  assert.equal(b.api(req(personA,'Правка РТТ',{token:'manager',tt:shopB})).item.id,remote1.item.id);
  assert.equal(b.api(req('Нет Такого','Нет сотрудника',{token:'utt',tt:shop})).error,'bad_target');
  assert.equal(b.api(req(personA,'Нет салона',{token:'manager',tt:'Несуществующий ТТ'})).error,'bad_target');
  const get=(token,id)=>items(token).find(r=>r.id===id);
  assert.equal(get('manager',remote1.item.id).mine,true);
  assert.equal(get('manager',remote1.item.id).inSalon,false);
  assert.equal(get('manager',unboundOut.item.id).inSalon,true);
  assert.equal(get('utt',remote1.item.id).inSalon,true);
  assert.equal(get('utt',remote3.item.id),undefined,'catalog access does not grant history access');
  assert.equal(get('seller',remote1.item.id).received,true);
  assert.equal(get('seller',remote2.item.id),undefined);
  assert.ok(b.notices.some(n=>n.to==='сидоров антон' && n.tab==='vmr_manual:'+remote2.item.id));
  assert.ok(b.notices.some(n=>n.to==='test-utt' && n.tab==='vmr_manual:'+remote2.item.id));
  b.rows.push(['legacy','test-tm','ТМ','ТМ',shop,'08.12.2026','50','{broken','Старая строка','','']);
  assert.equal(b.api(req(personA,'Не затираем старую строку',{date:'08.12.2026'})).ok,true);
  assert.equal(b.rows.filter(r=>r[5]==='08.12.2026').length,2);
  console.log('PASS Apps Script doPost: separate records, edits, salons, dates, roles, legacy rows, image and notifications.');
  const d=demo();
  await common(d.api);
  d.manager();
  for(const comment of ['Первый отчёт РТТ','Правка отчёта РТТ']) assert.equal((await d.api(req('',comment))).ok,true);
  const visible=(await d.api({action:'vmr_manual_get'})).items;
  assert.equal(visible.filter(r=>r.key==='тестовый ртт').length,1);
  console.log('PASS demo API: equivalent storage and unique IDs.');
})().catch(err=>{console.error(err);process.exitCode=1;});
