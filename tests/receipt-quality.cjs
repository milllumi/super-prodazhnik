const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const props=new Map([['IMPORT_SECRET','fixture'],['import_checks_last','{"at":"2026-12-01T10:00:00Z","rows":212}']]);
const ctx=vm.createContext({console,ContentService:{MimeType:{JSON:'json'},createTextOutput:t=>({setMimeType:()=>t})}});
vm.runInContext(fs.readFileSync(path.join(root,'Code.gs'),'utf8'),ctx);
const users={
  tm:{key:'тар тест',name:'Тар Тест',manager:true,roleTitle:'ТМ'},
  rtt:{key:'рт тест',name:'Рт Тест',manager:true,roleTitle:'РТТ'},
  utt:{key:'ут тест',name:'Ут Тест',manager:true,roleTitle:'УТТ'},
  a:{key:'аан продавец первый',name:'Аан Продавец Первый',roleTitle:'ПТТ'},
  b:{key:'ббн продавец второй',name:'Ббн Продавец Второй',roleTitle:'СП'},
  dup1:{key:'двойной продавец первый',name:'Двойной Продавец Первый',roleTitle:'ПТТ'},
  dup2:{key:'двойной продавец второй',name:'Двойной Продавец Второй',roleTitle:'ПТТ'}
};
const shop='Мира 30а', noBinding='Другой салон', date='06.12.2026 10:12:34';
const row=(check,tt=shop,e='Аан Продавец',d=date,qty=1,sum=0,name='Модель')=>['Телефоны и планшеты',name,'','Демо',tt,e,check,d,'Карта',qty,sum];
const noSheet={getSheetByName:()=>null,getSpreadsheetTimeZone:()=>testZone};
const cache=new Map();
let hits=0,cacheAvailable=true, shopBound=true, testZone='Europe/Moscow';
let reads=0,held=false,blocked=false,writes=0,warms=0,duplicate=false,sourceMissing=false,bindingsAvailable=true;
let data=[Array(11).fill('header')];
const core={getLastRow:()=>data.length,getMaxRows:()=>60001,
  getRange(r,c,l=1,w=1){
    const read=()=>{reads++;assert.ok(held,'raw data snapshot locked');return Array.from({length:l},(_,i)=>Array.from({length:w},(_,j)=>data[r+i-1]?.[c+j-1]??''));};
    return {getValues:read,clearContent(){assert.ok(held);writes++;for(let i=0;i<l;i++)for(let j=0;j<w;j++)(data[r+i-1] ||= [])[c+j-1]='';},
      setValues(rows){assert.ok(held);writes++;rows.forEach((v,i)=>v.forEach((cell,j)=>(data[r+i-1] ||= [])[c+j-1]=cell));},setNumberFormat(){assert.ok(held);}};
  }
};
const ss={...noSheet,getSheetByName:()=>sourceMissing?null:core};
Object.assign(ctx,{
  CacheService:{getScriptCache:()=>({get(k){if(!cacheAvailable)throw Error('cache offline');if(cache.has(k))hits++;return cache.get(k);},put:(k,v)=>cache.set(k,v)})},
  Utilities:{DigestAlgorithm:{SHA_256:'sha'},computeDigest:(_,s)=>[...crypto.createHash('sha256').update(s).digest()],formatDate:()=> '06.12.2026'},
  PropertiesService:{getScriptProperties:()=>({getProperty:k=>props.get(k),setProperty:(k,v)=>{assert.ok(held,'audit scope locked');props.set(k,v);}})},
  LockService:{getScriptLock:()=>({tryLock(){if(blocked||held)return false;held=true;return true;},waitLock(){assert.ok(!held);held=true;},releaseLock(){held=false;}})},
  SpreadsheetApp:{flush(){assert.ok(held);}},
  ss_:()=>ss, sheetByName_:()=>sourceMissing?null:core,sessionUser_:(_,token)=>users[token],
  readAccessRaw_:()=>Object.values(users).concat(duplicate?[users.tm]:[]),
  receiptQualityBindings_:()=>bindingsAvailable?{tmOf:new Map(shopBound?[[shop.toLowerCase(),users.tm.key]]:[])}:null,
  scheduleWarm_:()=>warms++
});
const api=b=>JSON.parse(ctx.doPost({postData:{contents:JSON.stringify(b)}}));
const report=(token='tm',extra={})=>api({action:'receipt_quality',token,...extra});
const imp=(rows,offset,total,extra={})=>api({action:'import_checks',secret:'fixture',rows,offset,total,...extra});
assert.deepEqual(report('missing'),{error:'auth'});
for(const token of ['rtt','utt','a','b'])assert.deepEqual(report(token),{error:'forbidden'});
duplicate=true;assert.deepEqual(report('tm'),{error:'forbidden'});duplicate=false;
assert.equal(reads,0,'forbidden requests do not read receipts at all');
blocked=true;assert.deepEqual(report(),{error:'busy'});blocked=false;
sourceMissing=true;assert.deepEqual(report(),{error:'source_missing'});sourceMissing=false;
data.push(row('001'),row('001',shop,'Ббн Продавец'),row('001',shop,'Ббн Продавец','05.12.2026'),row('001',noBinding,'Двойной Продавец'),row('002',''),
  row('003',shop,'','31.02.2026'),row('#N/A',shop,'Аан Продавец',date,0,0,'Товар'),row('004',shop,'Аан Продавец',date,0,0,'#N/A'),
  Array(11).fill(''),['Группа','','','','','','','','',0,0], row('005',shop,'Аан Продавец',date,-1,-50,'Возврат'));
let r=report();
assert.equal(r.importStatus.status,'legacy');
assert.equal(r.rawCount,9);
assert.equal(r.receiptCount,5);
assert.equal(r.knownIssues,3,'count distinct known receipts even if reasons overlap');
assert.equal(r.unknownIssues,3,'rows with missing key not falsely grouped by check number');
assert.equal(r.counts.employee_conflict.receipts,1);
assert.equal(r.counts.employee_unbound.receipts,1);
assert.equal(r.counts.shop_unbound.receipts,1);
assert.equal(r.counts.shop_missing.lines,1);
assert.equal(r.counts.check_missing.lines,1);
assert.equal(r.counts.date_invalid.lines,1);
assert.equal(r.counts.line_incomplete.receipts,1);
assert.equal(r.rows.filter(c=>c.check==='001').length,2,'same check number in different salons is not one receipt');
assert.ok(r.rows.every(x=>!Object.hasOwn(x,'amount')&&!Object.hasOwn(x,'customer')));
r=report('tm',{filter:'employee_conflict',page:9001});
assert.equal(r.rows.length,1); assert.equal(r.rows[0].lineCount,2); assert.equal(r.page,1);
bindingsAvailable=false;
r=report();assert.equal(r.bindings,false);assert.equal(r.counts.shop_unbound.receipts,0);
bindingsAvailable=true;
assert.equal(writes,0,'journal never writes the sheet');
data=[data[0],...Array.from({length:110},(_,i)=>row('x'+i,shop,'',date))];
r=report('tm',{filter:'employee_missing',page:3});
assert.equal(r.matched,110);assert.equal(r.pages,3);assert.equal(r.rows.length,10);
assert.equal(r.rows[0].row,11);
data=[data[0]];
// Chunk 3 reaches the legacy terminal condition before chunk 2. Journal still flags the gap.
assert.equal(imp([row('1')],0,3).ok,true);
assert.equal(imp([row('3')],2,3).ok,true);
r=report();assert.equal(r.importStatus.status,'partial');assert.equal(r.importStatus.seen,2);assert.equal(r.importStatus.total,3);
assert.equal(imp([row('3')],2,3).ok,true);assert.equal(report().importStatus.seen,2);
assert.equal(imp([row('2')],1,3).ok,true);
r=report();assert.equal(r.importStatus.status,'complete');assert.equal(r.rawCount,3);assert.equal(r.importStatus.seen,3);
assert.equal(imp([row('4')],0,4,{secret:'invalid'}).error,'forbidden');
assert.equal(report().importStatus.total,3);
const hitsBefore=hits;
r=report('tm',{filter:'employee_missing',page:2});
assert.equal(hits,hitsBefore+1,'different filters and pages reuse verified complete snapshot');
assert.equal(r.matched,0);
const beforeManual=hits;
data[1][5]='';
r=report();
assert.equal(hits,beforeManual,'same-row manual edit misses cache even with unchanged import confirmation');
assert.equal(r.counts.employee_missing.receipts,1);
shopBound=false;
r=report();assert.equal(r.counts.shop_unbound.receipts,3,'manual binding edits affect report');shopBound=true;
const originalName=users.a.name; users.a.name='Совсем Другое Имя';
r=report();assert.equal(r.counts.employee_unbound.receipts,2,'manual access roster edits affect report');users.a.name=originalName;
data[1][7]=vm.runInContext("new Date('2026-12-06T00:00:00.000Z')",ctx);
r=report();assert.equal(r.counts.date_invalid.lines,0);
data[1][7]='2026-12-06T00:00:00.000Z';
r=report();assert.equal(r.counts.date_invalid.lines,1,'typed Date and ISO literal cannot collide');
cacheAvailable=false;
r=report();assert.equal(r.counts.date_invalid.lines,1,'cache outage does not block a live report');cacheAvailable=true;
const cacheHits=hits;
assert.deepEqual(report('rtt'),{error:'forbidden'});
assert.equal(hits,cacheHits,'denied requests cannot look up a verified snapshot');
testZone='UTC';
r=report();assert.equal(r.tz,'UTC');assert.equal(hits,cacheHits,'zone changes require fresh index');
testZone='Europe/Moscow';
data=[data[0],...Array.from({length:211},(_,i)=>row('y'+i))];
const beforeReject=writes; assert.equal(imp([row('short')],0,5).error,'too_small'); assert.equal(writes,beforeReject);
assert.equal(report().history[0].status,'rejected'); assert.equal(report().history[0].oldRows,211);
assert.equal(imp([row('new')],0,1,{force:true}).ok,true);
assert.equal(report().importStatus.status,'complete');assert.equal(report().history[0].status,'complete');
console.log('PASS receipt journal: access denial, honest diagnostics and pagination, import coverage gaps/duplicates, rejected attempt and read-only review');
