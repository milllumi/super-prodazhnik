const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const root = process.argv[2] || '.';
const read = f=>fs.readFileSync(path.join(root,f),'utf8');

const t = { value: '2026-12-06T15:00:00.000Z' };
class Clock extends Date {
  constructor(...a) { super(...(a.length ? a : [t.value])); }
  static now() { return +new Date(t.value); }
}
const people = {
  tm:{key:'тм тест',roleTitle:'ТМ',manager:true},
  rtt:{key:'ртт тест',roleTitle:'РТТ',manager:true},
  utt:{key:'утт тест',roleTitle:'УТТ',manager:true},
  outsider:{key:'чужой ртт',roleTitle:'РТТ',manager:true},
  employee:{key:'сотрудник тест',roleTitle:'ПТТ',manager:false},
  other:{key:'птт тест',roleTitle:'ПТТ',manager:false},
};
const tm=people.tm.key, rtt=people.rtt.key, utt=people.utt.key, employee=people.employee.key;
const tt='КЗН Мира 30а БЛН', ttOther='КЗН Мира 30а МТС';
let shops={ [rtt]:[tt], [utt]:[tt], [people.outsider.key]:[ttOther] };
const props = new Map(), sheets = new Map(), pushed = [];
let uuid=0, locked=false;
const fakeSheet=()=>{
  const values=[];
  return {values, hidden:false, getLastRow:()=>values.length, setFrozenRows:()=>{}, hideSheet(){this.hidden=true;}, deleteRows:(s,n)=>values.splice(s-1,n),
    getRange(row,col,len=1,width=1) {
      const stringify = x=>String(x ?? '');
      const get = ()=>Array.from({length:len},(_,i)=>Array.from({length:width},(_,j)=>values[row+i-1]?.[col+j-1] ?? ''));
      return { setNumberFormat(){return this;}, getValues:get, getDisplayValues:()=>get().map(r=>r.map(stringify)), getValue:()=>get()[0][0],
        setValues(v){assert.equal(v.length,len);v.forEach((cols,i)=>{assert.equal(cols.length,width);const line=values[row+i-1] ||= [];cols.forEach((cell,j)=>line[col+j-1]=cell);});},
        createTextFinder(pattern) {return { useRegularExpression(){return this;}, matchCase(){return this;}, findAll:()=>get().flat().filter(x=>new RegExp(pattern).test(x)).map(x=>({getValue:()=>x})) }; }
      };
    },
    getDataRange(){return this.getRange(1,1,values.length,Math.max(1,...values.map(r=>r.length)));},
  };
};
const ss={getSheetByName:n=>sheets.get(n),insertSheet(n){assert.equal(sheets.has(n),false);const sh=fakeSheet();sheets.set(n,sh);return sh;}};
const backend=vm.createContext({Date:Clock});
vm.runInContext(read('Code.gs'),backend);
const config=vm.runInContext('CONFIG',backend);
Object.assign(backend,{
  ss_:()=>ss,sessionUser_:(_,token)=>people[token],readAccessRaw_:()=>Object.values(people),kpiShops_:()=>shops,
  cached_:(_k,_ttl,get)=>get(),cacheDrop_:()=>{},pushSend_:item=>pushed.push(...item),
  SpreadsheetApp:{flush(){assert.equal(locked,true);}},
  PropertiesService:{getScriptProperties:()=>({getProperty:key=>props.get(key),setProperty:(key,val)=>props.set(key,val)})},
  Utilities:{DigestAlgorithm:{MD5:'md5'},computeDigest:(algo,s)=>crypto.createHash(algo).update(s).digest(),base64Encode:buffer=>buffer.toString('base64'),
    getUuid:()=>String(++uuid).padStart(8,'0')+'-uuid',
    formatDate(date,zone,format) {
      assert.equal(zone,'Europe/Moscow');
      const iso=new Date(+date+3*3600e3).toISOString();
      return format==='yyyy-MM-dd'?iso.slice(0,10):iso.slice(0,10).split('-').reverse().join('.')+' '+iso.slice(11,16);
    }},
  LockService:{getScriptLock:()=>({waitLock(){assert.equal(locked,false);locked=true;},tryLock(){if(locked)return false;locked=true;return true;},releaseLock(){locked=false;}})},
  ContentService:{MimeType:{JSON:'json'},createTextOutput:t=>({setMimeType:()=>t})},
});
const api=b=>JSON.parse(backend.doPost({postData:{contents:JSON.stringify(b)}}));
const request = (person,comment,answers={},extra={})=>({action:'vmr_manual_save',token:'tm',fio:people[person].key,tt,date:'06.12.2026',comment,answers,...extra});
const send = b=> {const a=api(b);assert.equal(a.ok,true,JSON.stringify(a));return a.item;};
const notesFor=token=>api({action:'notif_list',token}).items;
const at80={'1':1,'2':1,'3':1,'5':1,'7':0};
const under={'1':1,'2':0};

const first=request('employee','Новый замер ровно 80',at80,{requestId:'a'.repeat(32)});
const check = send(first);
assert.equal(api(first).duplicate,true,'offline retry acknowledges the existing VMR');
assert.equal(sheets.get('ВМР: очередь сводок').values.length,2,'offline retry did not queue a second event');
assert.equal(check.score,80);
assert.deepEqual(pushed.map(n=>n.to),[employee], 'pass alert goes immediately to evaluated employee only');
assert.equal(notesFor('employee')[0].manualId,check.id);
assert.equal(notesFor('employee')[0].tab,'vmr');
send(request('employee','Новый замер ровно 80',at80));
send(request('employee','Правка того же замера (80)',at80));
assert.deepEqual(pushed.map(n=>n.to),[employee], 'same manual ID did not notify employee again');

const other = send(request('other','Замер вне Мира Билайн, нужен разбор',under,{tt:ttOther}));
assert.equal(other.score,50);
assert.deepEqual(pushed.filter(n=>n.tab.endsWith(other.id)).map(n=>n.to),[people.other.key,people.outsider.key], 'urgent cannot cross brand/assignment');

const urgent = send(request('rtt','Сотрудник тоже руководитель',under));
assert.deepEqual(pushed.filter(n=>n.tab.endsWith(urgent.id)).map(n=>n.to),[rtt,utt], 'recipient with two roles got one notice; attached manager got urgent.');
assert.match(pushed.find(n=>n.to===rtt).title,/На вас/);
send(request('rtt','Правка уже оповещенного замера',under));
assert.equal(pushed.filter(n=>n.tab.endsWith(urgent.id)).length,2);
assert.equal(pushed.some(n=>n.to===tm),false,'TM gets no role-based immediate notices');

const ordinary = send(request('employee','Свежая правка обычного замера',at80,{date:'07.12.2026'}));
assert.notEqual(ordinary.id,check.id);
const revised = send(request('employee','Первый вариант ещё проходил порог',at80,{date:'08.12.2026'}));
send(request('employee','Правка из проходного в срочный',under,{date:'08.12.2026'}));
assert.deepEqual(pushed.filter(n=>n.tab.endsWith(revised.id)).map(n=>n.to),[employee,rtt,utt]);

backend.runManualVmrDigest_();
assert.equal(pushed.filter(n=>n.tab.startsWith('vmr_manual_digest:')).length,0,'manual invocation cannot send');
backend.runManualVmrDigest_({triggerUid:'daily'});
assert.equal(pushed.filter(n=>n.tab.startsWith('vmr_manual_digest:')).length,0,'never summarizes today');

shops={...shops,[utt]:[ttOther]}; // reassignment before delivery: clear former salon.
t.value='2026-12-07T06:02:00.000Z';
backend.runManualVmrDigest_({triggerUid:'daily'});
const notes=pushed.filter(n=>n.tab==='vmr_manual_digest:2026-12-06');
assert.deepEqual(notes.map(n=>n.to),[tm,rtt]);
assert.match(notes[0].text,/Замеров за день: 5\./, 'TM counts manual records, not repetitions');
assert.match(notes[1].text,/Замеров за день: 2\./, 'manager counts ordinary updates in currently assigned salon');
assert.deepEqual(notesFor('tm').map(n=>[n.tab,n.manualDigestDay]),[['vmr','2026-12-06']]);
const editsCount = sheets.get('ВМР: очередь сводок').values.length;
assert.ok(editsCount>6, 'daily queue recorded substantive changes');
assert.equal(sheets.get('ВМР: очередь сводок').hidden,true);
assert.equal(sheets.get(config.SHEET_MANUAL_VMR).values.length,6);
assert.equal(props.get('vmr:manual:digest:day'),'2026-12-06');
props.delete('vmr:manual:digest:day'); // interruption after notification append, before setting checkpoint
backend.runManualVmrDigest_({triggerUid:'daily'});
assert.equal(pushed.filter(n=>n.tab==='vmr_manual_digest:2026-12-06').length,2,'stored notification IDs prevent digest re-send after missing checkpoint');
assert.equal(notesFor('tm').length,1);
t.value='2026-12-20T06:02:00.000Z';
backend.runManualVmrDigest_({triggerUid:'daily'});
assert.equal(sheets.get('ВМР: очередь сводок').values.length,1, 'old events cleaned up');

const frontend=read('index.html');
const ui=vm.createContext({ TASK_OPEN:false,emptyTaskVmrFilter:()=>({}),tasksOpen:()=> 'tasks',manualVmrFromNotification:id=>id });
vm.runInContext(frontend.slice(frontend.indexOf('function manualNotifId('),frontend.indexOf('function bellToast(')),ui);
assert.equal(ui.openNotifTarget(notesFor('tm')[0]),'tasks');
assert.equal(ui.TASK_TAB,'vmr');
assert.equal(ui.openNotifTarget(notesFor('employee').find(n=>n.manualId===check.id)),check.id);
console.log('PASS manual VMR alerts via doPost, dedupe, salon boundaries, threshold, digest, trigger + notification route');
