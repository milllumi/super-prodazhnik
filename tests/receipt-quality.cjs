const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const zlib=require('node:zlib');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const props=new Map([['IMPORT_SECRET','fixture'],['import_checks_last','{"at":"2026-12-01T10:00:00Z","rows":212}']]);
const ctx=vm.createContext({console,ContentService:{MimeType:{JSON:'json'},createTextOutput:t=>({setMimeType:()=>t})}});
vm.runInContext(fs.readFileSync(path.join(root,'Code.gs'),'utf8'),ctx);
const users={
  tm:{key:'тар тест',name:'Тар Тест',manager:true,roleTitle:'ТМ'},
  secondTm:{key:'другой тм',name:'Другой ТМ',manager:true,roleTitle:'ТМ'},
  rtt:{key:'рт тест',name:'Рт Тест',manager:true,roleTitle:'РТТ'},
  utt:{key:'ут тест',name:'Ут Тест',manager:true,roleTitle:'УТТ'},
  a:{key:'аан продавец первый',name:'Аан Продавец Первый',roleTitle:'ПТТ'},
  b:{key:'ббн продавец второй',name:'Ббн Продавец Второй',roleTitle:'СП'},
  dup1:{key:'двойной продавец первый',name:'Двойной Продавец Первый',roleTitle:'ПТТ'},
  dup2:{key:'двойной продавец второй',name:'Двойной Продавец Второй',roleTitle:'ПТТ'}
};
const shop='Мира 30а', noBinding='Другой салон', date='06.12.2026 10:12:34';
const row=(check,tt=shop,e='Аан Продавец',d=date,qty=1,sum=0,name='Модель')=>['Телефоны и планшеты',name,'','Демо',tt,e,check,d,'Карта',qty,sum];
const noSheet={getId:()=>sourceId,getSheetByName:()=>null,getSpreadsheetTimeZone:()=>testZone};
const cache=new Map();
let hits=0,warmEnabled=false,cacheAvailable=true, shopBound=true, testZone='Europe/Moscow', sourceId='book1', bindReads=0;
let now=Date.now();
ctx.testNow=()=>now;
vm.runInContext('Date.now=testNow',ctx);
let bookRevision=1000,kpiRevision=2000,driveFailure=false,updateDuringRead=false;
let reads=0,held=false,blocked=false,writes=0,warms=0,duplicate=false,sourceMissing=false,bindingsAvailable=true;
let data=[Array(11).fill('header')];
const core={getSheetId:()=>42,getLastRow:()=>data.length,getMaxRows:()=>60001,
  getRange(r,c,l=1,w=1){
    const read=()=>{reads++;if(updateDuringRead)bookRevision++;assert.ok(held,'raw data snapshot locked');return Array.from({length:l},(_,i)=>Array.from({length:w},(_,j)=>data[r+i-1]?.[c+j-1]??''));};
    return {getValues:read,isBlank(){assert.ok(held);return !data.slice(r-1,r+l-1).some(row=>row.slice(c-1,c+w-1).some(v=>v!==undefined&&v!==''));},clearContent(){assert.ok(held);writes++;for(let i=0;i<l;i++)for(let j=0;j<w;j++)(data[r+i-1] ||= [])[c+j-1]='';},
      setValues(rows){assert.ok(held);writes++;rows.forEach((v,i)=>v.forEach((cell,j)=>(data[r+i-1] ||= [])[c+j-1]=cell));},setNumberFormat(){assert.ok(held);}};
  }
};
const ss={...noSheet,getSheetByName:()=>sourceMissing?null:core};
Object.assign(ctx,{
  CacheService:{getScriptCache:()=>({get(k){if(!cacheAvailable)throw Error('cache offline');if(!warmEnabled&&k.startsWith('rq-warm-'))return;if(cache.has(k))hits++;return cache.get(k);},put:(k,v)=>cache.set(k,v),getAll:keys=>Object.fromEntries(keys.filter(k=>cache.has(k)).map(k=>[k,cache.get(k)])),putAll:entries=>Object.entries(entries).forEach(([k,v])=>{if(warmEnabled||!k.startsWith('rq-warm-'))cache.set(k,v);})})},
  Utilities:{DigestAlgorithm:{SHA_256:'sha'},computeDigest:(_,s)=>[...crypto.createHash('sha256').update(s).digest()],formatDate:()=> '06.12.2026',getUuid:crypto.randomUUID,newBlob:v=>({bytes:Buffer.from(v)}),gzip:b=>({getBytes:()=>zlib.gzipSync(b.bytes)}),ungzip:b=>({getDataAsString:()=>zlib.gunzipSync(b.bytes).toString('utf8')}),base64Encode:b=>Buffer.from(b).toString('base64'),base64Decode:s=>Buffer.from(s,'base64')},
  PropertiesService:{getScriptProperties:()=>({getProperty:k=>props.get(k),setProperty:(k,v)=>{assert.ok(held||k==='receipt_quality_sheet_edit_v1','audit scope locked');props.set(k,v);}})},
  LockService:{getScriptLock:()=>({tryLock(){if(blocked||held)return false;held=true;return true;},waitLock(){assert.ok(!held);held=true;},releaseLock(){held=false;}})},
  SpreadsheetApp:{flush(){assert.ok(held);}},
  DriveApp:{getFileById:id=>({getLastUpdated(){if(driveFailure)throw Error('metadata unavailable');return new Date(id==='kpi1'?kpiRevision:bookRevision);}})},
  kpiSpreadsheetIdRaw_:()=> 'kpi1',

  ss_:()=>ss, sheetByName_:()=>sourceMissing?null:core,sessionUser_:(_,token)=>users[token],
  readAccessRaw_:()=>Object.values(users).concat(duplicate?[users.tm]:[]),
  receiptQualityBindings_:()=>{bindReads++;return bindingsAvailable?{tmOf:new Map(shopBound?[[shop.toLowerCase(),users.tm.key]]:[])}:null;},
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
r=report('tm',{refreshSnapshot:true});assert.equal(r.bindings,false);assert.equal(r.counts.shop_unbound.receipts,0);
bindingsAvailable=true;
assert.equal(writes,0,'journal never writes the sheet');
bookRevision++;
data=[data[0],...Array.from({length:110},(_,i)=>row('x'+i,shop,'',date))];
r=report('tm',{filter:'employee_missing',page:3});
assert.equal(r.matched,110);assert.equal(r.pages,3);assert.equal(r.rows.length,10);
assert.equal(r.rows[0].row,11);
assert.equal(r.sourceView,'sheet');
assert.equal(r.importStatus.status,'legacy');
assert.ok(r.snapshotId,'manual-sheet browsing does not require the old import marker to be current');
const manualID=r.snapshotId, firstReads=reads, firstBindReads=bindReads;
r=report('tm',{snapshotId:manualID,filter:'employee_missing',page:2});
assert.equal(r.reusedSnapshot,true);
assert.equal(r.page,2);
assert.equal(reads,firstReads,'manual filters do not reread raw receipts');
assert.equal(bindReads,firstBindReads,'manual filters do not reopen KPI grids');
r=report();
assert.equal(r.reusedSnapshot,true,'returning to the journal can use the same verified snapshot');
assert.equal(r.snapshotId,manualID);
const sheetEdit=(sheet='Группа товаров',column=1)=>ctx.onBookEdit_({source:{getId:()=>vm.runInContext('CONFIG.SPREADSHEET_ID',ctx)},range:{getColumn:()=>column,getSheet:()=>({getName:()=>sheet})}});
sheetEdit('Ссылки');sheetEdit('Группа товаров',12);
assert.equal(props.has('receipt_quality_sheet_edit_v1'),false);
data[1][5]='Аан Продавец';  // same number of rows; Drive timestamp still unchanged
sheetEdit();
r=report('tm',{snapshotId:manualID,filter:'employee_missing'});
assert.equal(r.matched,109);
assert.notEqual(r.snapshotId,manualID);
let changed=r.snapshotId;
data[2][5]='Аан Продавец';
sheetEdit(); // must invalidate even an edit immediately after the first
r=report('tm',{snapshotId:changed,filter:'employee_missing'});
assert.equal(r.matched,108);
assert.notEqual(r.snapshotId,changed);
changed=r.snapshotId;
shopBound=false;kpiRevision++;
r=report('tm',{snapshotId:changed});
assert.equal(r.counts.shop_unbound.receipts,110);
assert.notEqual(r.snapshotId,changed);
shopBound=true;kpiRevision++;
changed=r.snapshotId;
bookRevision++;data.splice(1,1); // row deletion without an onEdit event
r=report('tm',{snapshotId:changed});
assert.equal(r.rawCount,109);assert.notEqual(r.snapshotId,changed);
driveFailure=true;
r=report('tm',{snapshotId:r.snapshotId});
assert.equal(r.snapshotId,undefined,'metadata outage forces a real read');
assert.equal(r.rawCount,109);
driveFailure=false;
updateDuringRead=true;
r=report('tm',{refreshSnapshot:true});
assert.equal(r.snapshotId,undefined,'do not publish an unstable source snapshot');
updateDuringRead=false;
assert.equal(writes,0,'manual checks may cache results, but never write business rows');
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
r=report('tm',{filter:'employee_missing',page:2,refreshSnapshot:true});
assert.ok(hits>hitsBefore,'different filters and pages reuse verified complete snapshot');
assert.equal(r.matched,0);
const beforeManual=hits;
data[1][5]='';
r=report('tm',{refreshSnapshot:true});
assert.equal(hits,beforeManual,'same-row manual edit misses cache even with unchanged import confirmation');
assert.equal(r.counts.employee_missing.receipts,1);
shopBound=false;kpiRevision++;
r=report();assert.equal(r.counts.shop_unbound.receipts,3,'manual binding edits affect report');shopBound=true;kpiRevision++;
const originalName=users.a.name; users.a.name='Совсем Другое Имя';
r=report();assert.equal(r.counts.employee_unbound.receipts,2,'manual access roster edits affect report');users.a.name=originalName;
bookRevision++;data[1][7]=vm.runInContext("new Date('2026-12-06T00:00:00.000Z')",ctx);
r=report();assert.equal(r.counts.date_invalid.lines,0);
bookRevision++;data[1][7]='2026-12-06T00:00:00.000Z';
r=report();assert.equal(r.counts.date_invalid.lines,1,'typed Date and ISO literal cannot collide');
cacheAvailable=false;
r=report();assert.equal(r.counts.date_invalid.lines,1,'cache outage does not block a live report');cacheAvailable=true;
const cacheHits=hits;
assert.deepEqual(report('rtt'),{error:'forbidden'});
assert.equal(hits,cacheHits,'denied requests cannot look up a verified snapshot');
testZone='UTC';bookRevision++;
r=report('tm',{refreshSnapshot:true});assert.equal(r.tz,'UTC');assert.equal(hits,cacheHits,'zone changes require fresh index');
testZone='Europe/Moscow';
data=[data[0],...Array.from({length:211},(_,i)=>row('y'+i))];
const beforeReject=writes; assert.equal(imp([row('short')],0,5).error,'too_small'); assert.equal(writes,beforeReject);
assert.equal(report().history[0].status,'rejected'); assert.equal(report().history[0].oldRows,211);
assert.equal(imp([row('new')],0,1,{force:true}).ok,true);
assert.equal(report().importStatus.status,'complete');assert.equal(report().history[0].status,'complete');
const badRows=Array.from({length:110},(_,i)=>row('page'+i,shop,'',date));
assert.equal(imp(badRows,0,110,{force:true}).ok,true);
const firstPage=report();
assert.ok(firstPage.snapshotId);assert.equal(firstPage.pages,3);
const zeroReads=reads,zeroBindings=bindReads;
const warm=report('tm',{snapshotId:firstPage.snapshotId,filter:'employee_missing',page:3});
assert.equal(warm.reusedSnapshot,true);assert.equal(warm.snapshotId,firstPage.snapshotId);
assert.equal(warm.at,firstPage.at);assert.equal(warm.page,3);assert.equal(warm.rows.length,10);
assert.equal(reads,zeroReads,'warm page/filter never reads raw Sheets');
assert.equal(bindReads,zeroBindings,'warm page/filter never reads booking/binding Sheets');
assert.deepEqual(report('secondTm',{snapshotId:firstPage.snapshotId}),{error:'forbidden'});
assert.deepEqual(report('secondTm',{snapshotId:firstPage.snapshotId,refreshSnapshot:true}),{error:'forbidden'});
assert.deepEqual(report('rtt',{snapshotId:firstPage.snapshotId}),{error:'forbidden'});
sourceId='book2';
assert.deepEqual(report('tm',{snapshotId:firstPage.snapshotId}),{error:'forbidden'});
sourceId='book1';
assert.equal(reads,zeroReads,'forbidden snapshots do not fall back to live raw reads');
data[1][5]='Аан Продавец';
assert.equal(report('tm',{snapshotId:firstPage.snapshotId,filter:'employee_missing'}).matched,110,'dated snapshot stays consistent after manual change');
assert.equal(reads,zeroReads);
const refreshed=report('tm',{snapshotId:firstPage.snapshotId,refreshSnapshot:true,filter:'employee_missing'});
assert.equal(reads,zeroReads+1);assert.equal(refreshed.matched,109);assert.ok(refreshed.snapshotId);assert.notEqual(refreshed.snapshotId,firstPage.snapshotId);
now+=61000;
const expired=report('tm',{snapshotId:refreshed.snapshotId});
assert.equal(reads,zeroReads+2);
assert.notEqual(expired.snapshotId,refreshed.snapshotId);
assert.equal(imp([row('partial')],0,5,{force:true}).ok,true);
const afterImport=report('tm',{snapshotId:expired.snapshotId});
assert.equal(afterImport.importStatus.status,'partial');assert.equal(afterImport.snapshotId,undefined);assert.equal(afterImport.rawCount,1);
assert.deepEqual(report('tm',{snapshotId:'<not-a-real-id>'}),{error:'bad_request'});
function readsFor({rowCount=24275,occupied=[],hint=undefined,blankFailure=false,insertAt=0,growAt=0}) {
 const events=[];let physical=rowCount, insertAfterRead=insertAt||growAt;
 const content=new Map(occupied.map(([r,col,value])=>[r,{col,value}]));
 const sh={getLastRow:()=>physical,getRange(r,c,len=1,w=1){
  return {
   getRow:()=>r,
   createTextFinder(pattern){
    assert.equal(c,1);assert.equal(r,2);assert.equal(w,11);assert.equal(pattern,'[\\s\\S]');
    events.push(['find',r,len]);
    return {useRegularExpression(v){assert.equal(v,true);return this;},
     matchFormulaText(v){assert.equal(v,true);return this;},
     startFrom(v){assert.equal(v.getRow(),Math.min(60001,physical));return this;},
     findPrevious(){const h=hint===undefined?Math.max(0,...content.keys()):hint;
       return h ? {getRow:()=>h} : null;}};
   },
   isBlank(){
    assert.equal(c,1);assert.equal(w,11);events.push(['blank',r,len]);
    if(blankFailure)throw Error('blank check unavailable');
    return !Array.from(content.keys()).some(n=>n>=r&&n<r+len);
   },
   getValues(){
    assert.equal(c,1);assert.equal(w,11);events.push(['values',r,len]);
    const values=Array.from({length:len},(_,i)=>{
      const row=Array(11).fill(''), cell=content.get(r+i);
      if(cell)row[cell.col-1]=cell.value;
      return row;
    });
    if(insertAfterRead){content.set(insertAfterRead,{col:11,value:91});physical=Math.max(physical,insertAfterRead);insertAfterRead=0;}
    return values;
   }};
 }};
 return [ctx.receiptQualityReadRows_(sh),events];
}
for(const rowNo of [2,17,1024,2049,2050,6054,8194,24275]){
 const oldDate=new Date(2026,11,7);
 const [scan,ranges]=readsFor({occupied:[[rowNo,8,oldDate]]});
 assert.equal(scan.rows.length,rowNo-1,'range length follows actual last row');
 assert.equal(scan.sheetRows,24274);
 assert.equal(scan.truncated,false);
 assert.equal(scan.rows.at(-1)[7],oldDate,'typed cells are not replaced with formatted strings');
 assert.equal(ranges.filter(e=>e[0]==='values').length,1);
}
let [sparse,ranges]=readsFor({occupied:[[2,1,'head'],[1024,7,'last']],hint:1024});
assert.deepEqual(ranges,[['find',2,24274],['blank',1025,23251],['values',2,1023],['blank',1025,23251]]);
assert.equal(sparse.rows.at(-1)[6],'last');
[sparse,ranges]=readsFor({occupied:[[2,1,'head'],[23897,11,0]],hint:2});
assert.equal(sparse.rows.length,23896,'large quiet gap does not hide a numeric zero in column K');
assert.equal(sparse.rows.at(-1)[10],0);
assert.ok(ranges.filter(e=>e[0]==='blank').length<20,'fallback finds the exact end using logarithmic probes');
[sparse,ranges]=readsFor({occupied:[[310,6,'seller without receipt number']],hint:0});
assert.equal(sparse.rows.length,309,'if native text search misses the record the verified boundary still includes it');
assert.equal(sparse.rows.at(-1)[5],'seller without receipt number');
[sparse,ranges]=readsFor({occupied:[]});
assert.equal(sparse.rows.length,0,'empty A:K does not read formula-only rows');
assert.equal(ranges.some(e=>e[0]==='values'),false);
[sparse,ranges]=readsFor({occupied:[[1024,7,'first']],blankFailure:true});
assert.equal(sparse.rows.length,24274,'unavailable blank-check falls back to full read');
[sparse,ranges]=readsFor({occupied:[[1024,7,'first']],insertAt:4000});
assert.equal(sparse.rows.length,24274,'paste during the first read forces a full check');
assert.equal(sparse.rows[3998][10],91);
[sparse,ranges]=readsFor({rowCount:1100,occupied:[[1024,7,'first']],growAt:3400});
assert.equal(sparse.rows.length,3399,'sheet growth during read expands the fallback range');
assert.equal(sparse.rows.at(-1)[10],91);
[sparse,ranges]=readsFor({rowCount:62000,occupied:[[61000,11,1]]});
assert.equal(sparse.rows.length,60000);
assert.equal(sparse.truncated,true,'previous safety ceiling is unchanged and visible');
assert.deepEqual(ranges,[['blank',60002,1999],['values',2,60000]]);
[sparse,ranges]=readsFor({rowCount:62000,occupied:[[1024,11,12]]});
assert.equal(sparse.rows.length,1023);
assert.equal(sparse.truncated,false,'formula-only rows beyond the ceiling do not mean the receipts were truncated');
assert.deepEqual(report('rtt',{measure:true}),{error:'forbidden'},'denied roles never receive diagnostic timings');
assert.deepEqual(report('missing',{measure:true}),{error:'auth'});
assert.equal(imp([row('diagnostic')],0,1,{force:true}).ok,true);
const prof=report('tm',{measure:true,refreshSnapshot:true});
assert.ok(prof.snapshotId);
assert.deepEqual(Object.keys(prof.timings),['accessMs','sourceMetadataMs','lockMs','auditMs','readSheetMs','bindingsMs','indexMs','saveSnapshotMs','responseMs','totalMs']);
assert.ok(Object.values(prof.timings).every(n=>Number.isSafeInteger(n)&&n>=0));
assert.equal(prof.timings.totalMs,Object.values(prof.timings).slice(0,-1).reduce((a,b)=>a+b,0));
assert.deepEqual(prof.scan,{sheetRows:211,rowsRead:1});
assert.equal(prof.rawCount,1);
const cachedProfile=report('tm',{measure:true,snapshotId:prof.snapshotId});
assert.equal(cachedProfile.reusedSnapshot,true);
assert.equal(cachedProfile.timings.readSheetMs,undefined);
assert.equal(cachedProfile.timings.bindingsMs,undefined);
assert.equal(cachedProfile.scan,undefined);
assert.equal(report('tm',{snapshotId:prof.snapshotId}).timings,undefined,'timing output never persists in the shared snapshot');
// The scheduled builder can run without any browser session, but the
// prepared model cannot bypass authorization or the current source revision.
warmEnabled=true;
const clearPage=()=>[...cache.keys()].filter(k=>k.startsWith('rq-page-')||k.startsWith('rq-latest-')).forEach(k=>cache.delete(k));
clearPage();
const preReads=reads, preWrites=writes;
assert.equal(ctx.prepareReceiptQualityJournal().status,'prepared');
assert.equal(reads,preReads+1);
assert.equal(ctx.prepareReceiptQualityJournal().status,'current');
assert.equal(reads,preReads+1,'second background tick skips an unchanged current snapshot');
assert.equal(writes,preWrites);
assert.deepEqual(report('a',{preparedView:true}),{error:'forbidden'});
assert.deepEqual(report('rtt',{preparedView:true,warmOnly:true}),{error:'forbidden'});
const originalPrepared=report('tm',{preparedView:true,measure:true});
assert.equal(originalPrepared.fromPrepared,true);
assert.ok(originalPrepared.snapshotId&&originalPrepared.verifiedAt);
assert.equal(originalPrepared.preparedStale,undefined);
assert.equal(originalPrepared.timings.readSheetMs,undefined);
assert.equal(reads,preReads+1,'first view uses prepared model without touching receipt cells');
const exactSecond=report('secondTm',{preparedView:true});
assert.ok(exactSecond.snapshotId&&exactSecond.snapshotId!==originalPrepared.snapshotId);
assert.deepEqual(report('secondTm',{snapshotId:originalPrepared.snapshotId}),{error:'forbidden'});

// An unrelated same-book edit (e.g. login logging) cannot certify a stale
// snapshot as current. Only the new frontend may show it visibly dated.
bookRevision++;
now+=2000;
const stalePreview=report('tm',{preparedView:true});
assert.equal(stalePreview.preparedStale,true);
assert.equal(stalePreview.at,originalPrepared.at);
assert.equal(stalePreview.verifiedAt,undefined);
assert.equal(stalePreview.snapshotId,undefined);
assert.equal(reads,preReads+1);
const oldSite=report('tm');
assert.equal(oldSite.preparedStale,undefined,'old client never receives an unverified preview');
assert.equal(reads,preReads+2);
const explicit=report('tm',{refreshSnapshot:true,preparedView:true,measure:true});
assert.equal(explicit.fromPrepared,undefined);
assert.ok(Object.hasOwn(explicit.timings,'readSheetMs'));
assert.equal(reads,preReads+3);

clearPage();data[1][5]='';sheetEdit();
let before=reads;
let changedView=report('tm',{preparedView:true});
assert.equal(changedView.preparedStale,undefined,'receipt edit invalidates even the preview');
assert.equal(changedView.fromPrepared,undefined);
assert.equal(changedView.counts.employee_missing.receipts,1);
assert.equal(reads,before+1);
clearPage();kpiRevision++;shopBound=false;before=reads;
changedView=report('tm',{preparedView:true});
assert.equal(changedView.fromPrepared,undefined,'KPI changes invalidate even the preview');
assert.equal(changedView.counts.shop_unbound.receipts,1);
assert.equal(reads,before+1);
shopBound=true;kpiRevision++;
clearPage();assert.equal(ctx.prepareReceiptQualityJournal().status,'prepared');
now+=46*60000;before=reads;
assert.equal(ctx.prepareReceiptQualityJournal().status,'prepared','hourly check really rebuilds an aging snapshot, rather than relabelling it');
assert.equal(reads,before+1);
now+=76*60000;before=reads;
assert.equal(report('tm',{preparedView:true}).fromPrepared,undefined);
assert.equal(reads,before+1,'expired shared content falls back to actual sheet');

clearPage();kpiRevision++;
updateDuringRead=true;
assert.equal(ctx.prepareReceiptQualityJournal().status,'prepared_preview','a whole-book change while building cannot certify the result');
updateDuringRead=false;
const duringOtherWrite=report('tm',{preparedView:true});
assert.equal(duringOtherWrite.preparedStale,true);
assert.equal(duringOtherWrite.verifiedAt,undefined);
assert.equal(duringOtherWrite.snapshotId,undefined);
assert.equal(imp([row('incomplete')],0,5,{force:true}).ok,true);
before=reads;
assert.equal(ctx.prepareReceiptQualityJournal().status,'not_current','never warm incomplete imports');
assert.equal(reads,before);
r=report('tm',{preparedView:true});
assert.equal(r.importStatus.status,'partial');
assert.equal(r.fromPrepared,undefined);
assert.equal(r.rawCount,1);
const schedules=[];
ctx.warm_=(...args)=>schedules.push(args);
ctx.warmHourly_();
ctx.warmAfterImport_();
ctx.warmCache();
ctx.warmMore_();
assert.deepEqual(schedules,[[false,true],[true,true],[true],[false]],'only the existing hourly and after-edit schedules prepare the journal');
console.log('PASS receipt journal: access denial, honest diagnostics and pagination, import coverage gaps/duplicates, rejected attempt and read-only review');
