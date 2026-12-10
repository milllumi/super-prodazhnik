'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const c=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(__dirname,'..','Code.gs'),'utf8'),c);
const user=(name,role,manager)=>({name,key:c.norm_(name),roleTitle:role,manager});
const tm=user('Тестов Иван','ТМ',true),other=user('Другой ТМ','ТМ',true),seller=user('Продавец Один','ПТТ',false),s2=user('Продавец Два','СП',false),rtt=user('Руководитель Один','РТТ',true);
const shop=(name,code,owner=tm.key)=>({name,key:c.norm_(name),code,owner,brand:'Т2'}),A=shop('Салон А','01'),B=shop('Салон Б','02'),C=shop('Чужой','03',other.key);
const ctx={user:tm,owner:tm,period:'2026-12',bookId:'id',shops:[A,B],access:[tm,other,seller,s2,rtt],managers:[{key:rtt.key,name:rtt.name,role:rtt.roleTitle,codes:['01']}]};
const header=['Группа','Номенклатура','Характеристика','ТМ','Торговая точка','Продавец','Номер чека','Дата время чека','Тип оплаты','Количество','Сумма'];
const row=(id,g,n,q,k,opts={})=>[g,n,'',opts.owner??tm.name,opts.shop??A.name,opts.person??seller.name,id,opts.date??'02.12.2026 10:00:00','',q,k];
const phone=(id,opts={})=>row(id,'Телефоны и планшеты','Смартфон Тест',1,5000,opts);
const key=(id,opts={})=>row(id,'Телефоны и планшеты','Кнопочный телефон Тест',1,1500,opts);
const add=(id,opts={})=>row(id,'Аксессуары','Чехол Тест',2,300,opts);
const grid=[header,phone('secret-1'),add('secret-1'),phone('secret-2'),key('secret-3'),phone('secret-4'),key('secret-4'),phone('secret-5',{shop:B.name}),key('secret-6',{shop:B.name,person:s2.name}),phone('secret-1',{shop:B.name}),phone('secret-1',{date:'09.12.2026 10:00:00'}),phone('foreign',{shop:C.name,owner:other.name}),phone('invalid',{date:'31.11.2026 10:00:00'}),phone('conflict'),add('conflict',{person:s2.name}),phone('duplicate'),phone('duplicate'),phone('timestamp'),add('timestamp',{date:'02.12.2026 11:00:00'}),phone('refund'),row('refund','Аксессуары','Чехол',-1,-150),row('unknown','Телефоны и планшеты','Телефон Тест',1,5000),phone('cheap'),row('cheap','Аксессуары','Чехол',1,20)];
let n=0;const eq=(a,b)=>{assert.equal(a,b);n++;},run=(f={},x=ctx,g=grid)=>c.q34ReceiptAnalytics_(x,g,f,'2026-12-10','Europe/Moscow');
let v=run();eq(v.total.smart.checks,6);eq(v.total.smart.phoneOnly,4);eq(v.total.smart.phoneOnlyRate,4/6);eq(v.total.smart.attachment.eligibleChecks,6);eq(v.total.smart.attachment.addOns,2);eq(v.total.smart.attachment.withoutQualifiedAddOns,5);eq(v.total.smart.attachment.itemsPerSmartphone,2/6);eq(v.total.smart.attachment.penetration,1/6);eq(v.total.key.checks,2);eq(v.total.key.promotion.known,0);eq(v.total.key.promotion.missed,null);eq(v.total.key.promotion.unknown,2);eq(v.total.key.attachment,null);eq(v.total.mixed.checks,1);eq(v.total.unknown.checks,1);eq(v.sourceIssues,true);eq(v.shops[0].sourceIssues,true);eq(v.shops[1].sourceIssues,false);eq(v.weeks[0].week,'2026-11-30');eq(v.weeks[1].week,'2026-12-07');eq(JSON.stringify(v).includes('secret-'),false);eq(JSON.stringify(v).includes(seller.name),false);eq(JSON.stringify(v).includes(C.name),false);
eq(run({week:'2026-12-07'}).total.smart.checks,1);eq(run({codes:['02']}).total.smart.checks,2);eq(run({manager:rtt.key}).total.smart.checks,4);eq(run({device:'key'}).total.smart.checks,0);eq(run({device:'key'}).total.key.checks,2);
for(const f of [{codes:['03']},{codes:[]},{codes:['01','01']},{week:'2026-12-02'},{week:'2026-12-14'},{from:'2026-12-11'},{from:'2026-12-05',to:'2026-12-01'},{manager:other.key},{person:seller.key},{device:'bad'},{owner:other.key},{manager:rtt.key,codes:['02']}])eq(run(f).error,'bad_filter');
eq(run({},ctx,[header]).total.smart.attachment.itemsPerSmartphone,null);eq(run({},ctx,[header]).total.smart.phoneOnlyRate,null);eq(run({},ctx,[]),null);eq(run({}, {...ctx,shops:[{...A,code:null}]}),null);eq(run({}, {...ctx,shops:[A,C]}),null);eq(run({}, {...ctx,shops:[A,{...B,code:A.code}]}),null);
const own={...ctx,user:seller,shops:[A,B],managers:[]};eq(run({},own).total.key.checks,1);eq(run({manager:rtt.key},own).error,'bad_filter');eq(run({},own).total.smart.checks,6);
let flag='1',receipt='1',auth=0,reads=0,mode='';
c.PropertiesService={getScriptProperties:()=>({getProperty:k=>k==='Q34_GUEST_ENABLED'?flag:k==='Q34_RECEIPT_ENABLED'?receipt:null})};c.ss_=()=>({});
c.q34ReceiptScope_=()=>{auth++;if(mode==='logout'&&auth===3)return {error:'auth'};if(mode==='disable'&&auth===3)receipt='0';return {...ctx,bookId:mode==='scope'&&auth===2?'changed':'id'};};
c.q34ReceiptRead_=()=>({out:run(),signature:mode==='source'&&++reads===2?'changed':'source'});
const req={action:'q34_receipt_analytics_get',token:'t'},route=(m='',r=req)=>{mode=m;auth=reads=0;return c.q34ReceiptRoute_(r);};
eq(route().ok,true);eq(auth,3);eq(route('scope').error,'scope_changed');eq(route('source').error,'source_changed');eq(route('logout').error,'auth');eq(route('disable').error,'feature_disabled');receipt='1';eq(route('',{...req,owner:other.key}).error,'bad_filter');flag='0';eq(route().error,'feature_disabled');eq(auth,0);flag='1';receipt='0';eq(route().error,'feature_disabled');eq(auth,0);

const crypto=require('node:crypto'),secret='fixture-secret-only-not-production-123456';
c.Utilities={computeHmacSha256Signature:(value,key)=>[...crypto.createHmac('sha256',key).update(value).digest()]};
const task=(f={},x=ctx,g=grid,p=1,r)=>c.q34ReceiptTasks_(x,g,f,'2026-12-10','Europe/Moscow',secret,p,r);
const tasks=task();eq(tasks.total,8);eq(tasks.rows.length,8);eq(tasks.journalStatus,'unavailable');eq(tasks.reviewFilterAvailable,false);eq(tasks.rows.every(r=>r.phoneOnly&&r.reviewStatus==='unknown'&&r.violationConfirmed===false),true);
eq(tasks.rows.filter(r=>r.type==='smart').length,4);eq(tasks.rows.filter(r=>r.type==='key').length,2);eq(tasks.rows.filter(r=>r.type==='mixed').length,1);eq(tasks.rows.filter(r=>r.type==='unknown').length,1);
eq(new Set(tasks.rows.map(r=>r.ref)).size,8);eq(tasks.rows.every(r=>/^[a-f0-9]{64}$/.test(r.ref)&&/^[a-f0-9]{64}$/.test(r.revision)),true);eq(JSON.stringify(tasks).includes('secret-'),false);eq(JSON.stringify(tasks).includes(C.name),false);
const detail=tasks.rows.find(r=>r.code==='02'&&r.employee===s2.name);eq(task({},ctx,grid,1,detail.ref).detail.ref,detail.ref);eq(task({},own,grid,1,detail.ref).error,'not_found');eq(task({codes:['01']},ctx,grid,1,detail.ref).error,'not_found');
eq(task({},own).total,7);eq(task({},own).rows.every(r=>r.employee===seller.name),true);eq(task({device:'key'}).total,2);eq(task({week:'2026-12-07'}).total,1);eq(task({review:'pending'}).error,'bad_filter');eq(task({},ctx,grid,0).error,'bad_filter');eq(task({},ctx,grid,1,'raw-id').error,'bad_filter');eq(task({},ctx,grid,1,'0'.repeat(64)).error,'not_found');
eq(c.q34ReceiptTasks_(ctx,grid,{},'2026-12-10','Europe/Moscow','short',1).error,'source_unavailable');
const modified=[...grid];modified[modified.findIndex(r=>r[6]==='secret-2')]=phone('secret-2').map((x,i)=>i===10?6000:x);
const before=tasks.rows.find(r=>r.ref===task({},ctx,[header,phone('secret-2')]).rows[0].ref),after=task({},ctx,modified).rows.find(r=>r.ref===before.ref);eq(after.ref,before.ref);eq(after.revision===before.revision,false);
const large=[header,...Array.from({length:51},(_,i)=>phone('page-'+i))];eq(task({},ctx,large).pages,2);eq(task({},ctx,large).rows.length,50);eq(task({},ctx,large,2).rows.length,1);
let taskFlag='1',refSecret=secret;flag='1';receipt='1';c.PropertiesService={getScriptProperties:()=>({getProperty:k=>k==='Q34_GUEST_ENABLED'?flag:k==='Q34_RECEIPT_ENABLED'?receipt:k==='Q34_RECEIPT_TASKS_ENABLED'?taskFlag:k==='Q34_RECEIPT_REF_SECRET'?refSecret:null})};
c.q34ReceiptTasksRead_=()=>({out:task(),signature:mode==='source'&&++reads===2?'changed':'source'});
const treq={action:'q34_receipt_tasks_get',token:'t'},troute=(m='',r=treq)=>{mode=m;auth=reads=0;return c.q34ReceiptTasksRoute_(r);};
eq(troute().ok,true);eq(auth,3);eq(troute('scope').error,'scope_changed');eq(troute('source').error,'source_changed');eq(troute('logout').error,'auth');eq(troute('disable').error,'feature_disabled');receipt='1';eq(troute('',{...treq,employee:s2.key}).error,'bad_filter');taskFlag='0';eq(troute().error,'feature_disabled');eq(auth,0);taskFlag='1';refSecret='';eq(troute().error,'source_unavailable');eq(auth,0);


const jrHead=['Событие JSON','Подпись'],t=tasks.rows.find(r=>r.type==='smart'&&r.code==='01'),keyTask=tasks.rows.find(r=>r.type==='key'&&r.code==='01');
const event=(target,kind='comment',patch={})=>{const e=[1,kind,target.ref,target.revision,tm.key,target.code,'2026-12',c.norm_(target.employee),kind==='comment'?c.norm_(target.employee):tm.key,kind==='comment'?'ПТТ':'ТМ',kind==='comment'?'2026-12-10T09:00:00.000Z':'2026-12-10T10:00:00.000Z',kind==='comment'?'promoForgot':'',kind==='comment'?'Комментарий тест':'',kind==='decision'?'violation':'',kind==='decision'?'Проверено руководителем':''];for(const [i,v] of Object.entries(patch))e[i]=v;return e;};
const signed=e=>[JSON.stringify(e),c.q34ReceiptTaskHash_(secret,e)],parse=(...events)=>c.q34ReceiptJournalParse_([jrHead,...events.map(signed)],secret);
const project=(journal,review,ref,x=ctx,g=grid)=>c.q34ReceiptTasks_(x,g,{},'2026-12-10','Europe/Moscow',secret,1,ref,journal,review);
const empty=parse();eq(project(empty).journalStatus,'current_signed_only');eq(project(empty).legacyHistoryIncluded,false);eq(project(empty).rows.every(r=>r.reviewStatus==='no_current_comment'&&!r.violationConfirmed),true);
const comment=event(t),pending=parse(comment);eq(project(pending,'review').total,1);eq(project(pending,'review').rows[0].review.reasonLabel,'Забыл про акцию');eq(project(pending,'review').rows[0].violationConfirmed,false);eq(project(pending,'no_current_comment').total,7);
const decided=parse(comment,event(t,'decision'));eq(project(decided,'violation').total,1);eq(project(decided,'review').total,0);eq(project(decided,'violation').rows[0].violationConfirmed,true);eq(project(decided,'violation').rows[0].promotionStatus,'unknown');eq(project(decided,'closed').total,0);
const closed=parse(comment,event(t,'decision',{13:'closed',14:''}));eq(project(closed,'closed').total,1);eq(project(closed,'closed').rows[0].violationConfirmed,false);
const old=parse(event(t,'comment',{3:'a'.repeat(64)}));eq(project(old,'stale').total,1);eq(project(old,'stale').rows[0].review,null);
eq(project(pending,undefined,t.ref).detail.review.comment,'Комментарий тест');eq(project(pending,'violation',t.ref).error,'not_found');eq(project(undefined,'review').error,'bad_filter');
for(const invalid of [event(t,'comment',{11:'other'}),event(t,'comment',{12:''}),event(t,'comment',{8:s2.key}),event(t,'comment',{10:'2026-02-31T09:00:00.000Z'}),event(t,'comment',{0:2}),event(t,'comment',{2:'raw'}),event(t,'comment',{9:'ТМ'}),event(t,'comment',{14:'extra'})])eq(parse(invalid),null);
eq(parse(comment,comment),null);eq(parse(event(t,'decision')),null);eq(parse(comment,event(t,'decision',{9:'РТТ'})),null);eq(parse(comment,event(t,'decision',{14:''})),null);eq(parse(comment,event(t,'decision',{10:'2026-12-09T10:00:00.000Z'})),null);eq(parse(comment,event(t,'decision'),event(t,'decision')),null);eq(parse(comment,event(t,'decision',{5:'02'})),null);
eq(c.q34ReceiptJournalParse_([jrHead,[JSON.stringify(comment),'0'.repeat(64)]],secret),null);
eq(c.q34ReceiptJournalParse_([['wrong','Подпись']],secret),null);
const mismatch=parse(event(t,'comment',{5:'wrong'}));eq(project(mismatch).error,'source_unavailable');
const keyReview=parse(event(keyTask));eq(project(keyReview,'review').rows[0].promotionStatus,'unknown');eq(project(keyReview,'review').rows[0].violationConfirmed,false);
let sheetGrid=[jrHead,signed(comment)],formulas=[['',''],['','']],sheetCount=1,readCount=0;
const mockSheet={getName:()=> 'Q34 Журнал разбора чеков',getLastRow:()=>sheetGrid.length,getLastColumn:()=>2,getSheetId:()=>7,getRange:()=>({getFormulas:()=>formulas,getValues:()=>{readCount++;return sheetGrid;}})};
const mockBook={getSheets:()=>Array.from({length:sheetCount},()=>mockSheet)};
eq(c.q34ReceiptJournalRead_(mockBook,secret).journal.size,1);eq(readCount,1);sheetCount=0;eq(c.q34ReceiptJournalRead_(mockBook,secret),null);sheetCount=2;eq(c.q34ReceiptJournalRead_(mockBook,secret),null);sheetCount=1;formulas=[['',''],['=1','']];eq(c.q34ReceiptJournalRead_(mockBook,secret),null);


const creq={action:'q34_receipt_comment_save',token:'t',ref:t.ref,revision:t.revision,reason:'promoForgot',comment:'Комментарий тест'};
const dreq={action:'q34_receipt_decision_save',token:'t',ref:t.ref,revision:t.revision,decision:'violation',evidence:'Проверено руководителем'};
const ci=c.q34ReceiptWriteInput_(creq),di=c.q34ReceiptWriteInput_(dreq),at='2026-12-10T10:01:00.000Z';
eq(ci.kind,'comment');eq(di.kind,'decision');
for(const r of [{...creq,owner:tm.key},{...creq,reason:'other'},{...creq,comment:' '},{...creq,revision:'bad'},{...dreq,evidence:''},{...dreq,decision:'pending'},{...creq,comment:'x'.repeat(501)}])eq(c.q34ReceiptWriteInput_(r),null);
const plan=(cx=ctx,j=empty,input=ci,task=t)=>c.q34ReceiptWritePlan_(cx,task,j,input,at);
eq(plan().event[8],tm.key);eq(plan().event[9],'ТМ');eq(plan().event[4],tm.key);eq(plan().event[11],'promoForgot');
const ownT={...ctx,user:seller};eq(plan(ownT).event[8],seller.key);eq(plan({...ctx,user:s2}).error,'forbidden');eq(plan({...ctx,user:rtt,shops:[B]}).error,'forbidden');eq(plan({...ctx,user:rtt}).event[9],'РТТ');
eq(plan(ownT,pending,di).error,'forbidden');eq(plan(ctx,empty,di).error,'comment_required');eq(plan(ctx,pending,di).event[13],'violation');eq(plan(ownT,pending,ci).repeat,true);eq(plan(ctx,pending,ci).error,'conflict');eq(plan(ownT,pending,{...ci,comment:'Другое сообщение'}).error,'conflict');eq(plan(ctx,decided,di).repeat,true);eq(plan(ctx,decided,{...di,evidence:'Другое решение'}).error,'conflict');eq(plan(ctx,empty,ci,{...t,revision:'0'.repeat(64)}).error,'revision_changed');eq(plan(ctx,empty,ci,null).error,'not_found');
let wflag='1',wmode='',wAuth=0,wReads=0,wWrites=0,wRelease=0,wLocks=0,wJournal=empty,wTask=t;
c.PropertiesService={getScriptProperties:()=>({getProperty:k=>k==='Q34_RECEIPT_REF_SECRET'?secret:k==='Q34_RECEIPT_WRITE_ENABLED'?wflag:'1'})};
c.LockService={getScriptLock:()=>({tryLock:()=>{wLocks++;return wmode!=='busy'},releaseLock:()=>{wRelease++}})};
c.q34ReceiptScope_=()=>{wAuth++;if(wmode==='logout'&&wAuth===3)return {error:'auth'};if(wmode==='disable'&&wAuth===3)wflag='0';return {...ctx,bookId:wmode==='scope'&&wAuth===2?'changed':'id'};};
c.q34ReceiptWriteSnapshot_=()=>{wReads++;return {task:wTask,journal:wJournal,signature:wmode==='source'&&wReads===2?'changed':'data',journalSignature:wmode==='journal'&&wReads===2?'changed':'journal'};};
c.q34ReceiptAppend_=(_ss,_secret,_signature,e)=>{wWrites++;if(wmode==='flush')throw Error('uncertain');return {ok:true};};
const wr=(mode='',req=creq)=>{wmode=mode;wAuth=wReads=wWrites=wRelease=wLocks=0;return c.q34ReceiptWriteRoute_(req);};
eq(wr().ok,true);eq(wAuth,3);eq(wReads,2);eq(wWrites,1);eq(wRelease,1);eq(wr('busy').error,'busy');eq(wWrites,0);eq(wRelease,0);
for(const [m,e] of [['scope','scope_changed'],['source','source_changed'],['journal','source_changed'],['logout','auth'],['disable','feature_disabled']]){wflag='1';eq(wr(m).error,e);eq(wWrites,0);eq(wRelease,1);}
wflag='1';eq(wr('flush').error,'write_unconfirmed');eq(wWrites,1);eq(wRelease,1);wflag='0';eq(wr().error,'feature_disabled');eq(wLocks,0);wflag='1';
wJournal=parse(plan().event);eq(wr().repeat,true);eq(wWrites,0);eq(wr('',{...creq,comment:'Другой текст'}).error,'conflict');eq(wWrites,0);eq(wr('',dreq).ok,true);eq(wWrites,1);wTask={...t,revision:'0'.repeat(64)};eq(wr().error,'revision_changed');eq(wWrites,0);


// Exercise the actual append implementation in a deterministic in-memory sheet, not merely a route stub.
const actual=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(__dirname,'..','Code.gs'),'utf8'),actual);
actual.Utilities={computeHmacSha256Signature:(value,key)=>[...crypto.createHmac('sha256',key).update(value).digest()]};
let records=[jrHead.slice()],capacity=10,appendWrites=0,flushMode='',formulaAt=0,duplicateSheet=false;
const copy=v=>JSON.parse(JSON.stringify(v));
const ash={getName:()=> 'Q34 Журнал разбора чеков',getLastRow:()=>records.length,getLastColumn:()=>2,getMaxRows:()=>capacity,getSheetId:()=>77,
 getRange:(row,col,n,w)=>({getValues:()=>Array.from({length:n},(_,i)=>copy(records[row-1+i]??['',''])),getFormulas:()=>Array.from({length:n},(_,i)=>[formulaAt===row+i?'=1':'','']),setValues:v=>{appendWrites++;records[row-1]=copy(v[0]);}})};
const abook={getSheets:()=>duplicateSheet?[ash,ash]:[ash]};
actual.SpreadsheetApp={flush:()=>{if(flushMode==='throw')throw Error('uncertain');if(flushMode==='corrupt')records[records.length-1][1]='0'.repeat(64);if(flushMode==='remove_prior')records.splice(1,1);if(flushMode==='reorder')records.splice(1,2,records[2],records[1]);if(flushMode==='extra_blank')records.push(['','']);}};
const state=()=>actual.q34ReceiptJournalRead_(abook,secret);
const append=(e,sig=state()?.signature)=>actual.q34ReceiptAppend_(abook,secret,sig,e);
eq(append(comment).ok,true);eq(appendWrites,1);eq(state().journal.size,1);
eq(append(comment).error,'conflict');eq(appendWrites,1);
const dec=event(t,'decision');eq(append(dec).ok,true);eq(appendWrites,2);
eq(append(dec).error,'conflict');eq(appendWrites,2);
eq(append(event(keyTask),'wrong').error,'source_changed');eq(appendWrites,2);
capacity=records.length;eq(append(event(keyTask)).error,'journal_capacity');eq(appendWrites,2);capacity=10;
formulaAt=records.length+1;eq(append(event(keyTask)).error,'source_changed');eq(appendWrites,2);formulaAt=0;
duplicateSheet=true;eq(append(event(keyTask)).error,'source_unavailable');duplicateSheet=false;
flushMode='throw';assert.throws(()=>append(event(keyTask)));n++;eq(appendWrites,3);eq(state().journal.size,2);
flushMode='';eq(append(event(keyTask)).error,'conflict');eq(appendWrites,3);
flushMode='corrupt';eq(append(event(keyTask,'decision')).error,'write_unconfirmed');eq(state(),null);eq(appendWrites,4);
records=[jrHead.slice()];flushMode='';eq(append(event(t,'decision')).error,'conflict');eq(appendWrites,4);
// A correctly signed new event does not prove that the entire journal was preserved.
for(const mode of ['remove_prior','reorder','extra_blank']){
 records=[jrHead.slice()];flushMode='';eq(append(comment).ok,true);
 const previousWrites=appendWrites;flushMode=mode;const incoming=event(keyTask);
 eq(append(incoming).error,'write_unconfirmed');eq(appendWrites,previousWrites+1);
 const observed=state();eq(!!observed,true);eq(JSON.stringify(observed.journal.get(JSON.stringify([incoming[2],incoming[3]])).comment),JSON.stringify(incoming));
 // No destructive rollback or automatic retry.
}
records=[jrHead.slice()];flushMode='';
const two=tasks.rows.filter(r=>r.employee===seller.name&&r.ref!==t.ref).find(r=>r.type==='smart');
const repeatedJournal=parse(comment,dec,event(two),event(two,'decision'));
const repeatView=project(repeatedJournal);eq(repeatView.repeated.confirmed,2);eq(repeatView.repeated.minimum,2);eq(repeatView.repeated.employees.length,1);eq(repeatView.repeated.employees[0].count,2);eq(repeatView.repeated.employees[0].employee,seller.name);eq(repeatView.repeated.promotionSource,false);eq(repeatView.repeated.payrollConfirmed,false);
eq(project(repeatedJournal,'review').repeated.confirmed,2);eq(project(repeatedJournal,undefined,undefined,own).repeated,null);eq(project(undefined).repeated,null);
eq(project(parse(comment,dec)).repeated.employees.length,0);eq(project(old).repeated.confirmed,0);
const narrowed=c.q34ReceiptTasks_(ctx,grid,{codes:[two.code]},'2026-12-10','Europe/Moscow',secret,1,undefined,repeatedJournal);
eq(narrowed.repeated.confirmed,two.code===t.code?2:1);


const view=(j,kind,ref,x=ctx,g=grid,f={},page=1)=>c.q34ReceiptTasks_(x,g,f,'2026-12-10','Europe/Moscow',secret,page,ref,j,undefined,kind);
const history=parse(comment,dec,event(t,'comment',{3:'a'.repeat(64),10:'2026-12-09T09:00:00.000Z'}));
let h=view(history,'history',t.ref);eq(h.total,2);eq(h.rows[0].current,true);eq(h.rows[1].current,false);eq(h.rows[0].decision.result,'violation');eq(h.rows[1].decision,null);eq(h.legacyHistoryIncluded,false);eq(h.deliveryConfirmed,false);
eq(view(history,'history',t.ref,own).total,2);eq(view(history,'history',t.ref,{...ctx,user:s2}).error,'not_found');eq(view(history,'history',t.ref,ctx,grid,{codes:['02']}).error,'not_found');eq(view(history,'history',t.ref,ctx,[header]).error,'not_found');eq(view(history,'history',undefined).error,'bad_filter');eq(view(history,'history','0'.repeat(64)).error,'not_found');eq(view(undefined,'history',t.ref).error,'source_unavailable');
eq(view(pending,'inbox').total,1);eq(view(pending,'inbox').rows[0].kind,'review_requested');eq(view(pending,'inbox').rows[0].employee,seller.name);eq(view(pending,'inbox').rows[0].comment,undefined);eq(view(pending,'inbox',undefined,own).total,0);
eq(view(decided,'inbox').total,0);eq(view(decided,'inbox',undefined,own).total,1);eq(view(decided,'inbox',undefined,own).rows[0].result,'violation');eq(view(decided,'inbox',undefined,{...ctx,user:s2}).total,0);eq(view(decided,'inbox',undefined,{...ctx,user:rtt}).total,0);
eq(view(old,'inbox').total,0);eq(view(history,'inbox',undefined,own).total,1);eq(view(history,'inbox',t.ref).error,'bad_filter');eq(view(parse(plan().event),'inbox').total,0);eq(view(pending,'inbox').readTrackingAvailable,false);eq(JSON.stringify(view(pending,'inbox')).includes('secret-'),false);
eq(view(parse(event(t,'comment',{3:'a'.repeat(64),5:'wrong'})),'history',t.ref).error,'source_unavailable');
let hFlag='1',jFlag='1',hAuth=0,hReads=0,hMode='';
c.PropertiesService={getScriptProperties:()=>({getProperty:k=>k==='Q34_RECEIPT_REF_SECRET'?secret:k==='Q34_RECEIPT_HISTORY_ENABLED'?hFlag:k==='Q34_RECEIPT_JOURNAL_ENABLED'?jFlag:'1'})};
c.q34ReceiptScope_=()=>{hAuth++;if(hMode==='logout'&&hAuth===3)return {error:'auth'};if(hMode==='disable'&&hAuth===3)hFlag='0';return {...ctx,bookId:hMode==='scope'&&hAuth===2?'changed':'id'};};
c.q34ReceiptTasksRead_=()=>({out:view(history,'history',t.ref),signature:hMode==='source'&&++hReads===2?'changed':'source'});
const hr={action:'q34_receipt_history_get',token:'t',ref:t.ref},runH=(m='',r=hr)=>{hMode=m;hAuth=hReads=0;return c.q34ReceiptTasksRoute_(r);};
eq(runH().ok,true);eq(hAuth,3);eq(runH('scope').error,'scope_changed');eq(runH('source').error,'source_changed');eq(runH('logout').error,'auth');eq(runH('disable').error,'feature_disabled');hFlag='1';eq(runH('',{...hr,review:'all'}).error,'bad_filter');eq(runH('',{action:'q34_receipt_history_get',token:'t'}).error,'bad_filter');eq(runH('',{...hr,action:'q34_receipt_inbox_get'}).error,'bad_filter');jFlag='0';eq(runH().error,'feature_disabled');eq(hAuth,0);jFlag='1';hFlag='0';eq(runH().error,'feature_disabled');eq(hAuth,0);


const archiveKey='fixture-independent-archive-key-123456',closedAt='2027-01-01T00:00:00.000Z';
const archiveGrid=[jrHead,signed(comment),signed(dec),signed(event(two)),signed(event(two,'decision'))];
const manifest=c.q34ReceiptArchiveManifest_(archiveGrid,secret,archiveKey,'id','2026-12',closedAt);
eq(manifest.events,4);eq(manifest.rows,4);eq(manifest.period,'2026-12');eq(/^[a-f0-9]{64}$/.test(manifest.digest),true);
const verify=(g=archiveGrid,m=manifest,b='id',p='2026-12',key=archiveKey)=>c.q34ReceiptArchiveVerify_(g,secret,key,m,b,p);
eq(verify().ok,true);eq(verify().readAccessGranted,false);eq(verify().deletionAuthorized,false);
eq(verify(archiveGrid.slice(0,-1)).error,'archive_unverified');
eq(verify([jrHead,...archiveGrid.slice(3),...archiveGrid.slice(1,3)]).error,'archive_unverified');
eq(verify([...archiveGrid,['','']]).error,'archive_unverified');
eq(verify(archiveGrid,{...manifest,events:3}).error,'archive_unverified');
eq(verify(archiveGrid,{...manifest,signature:'0'.repeat(64)}).error,'archive_unverified');
eq(verify(archiveGrid,manifest,'foreign').error,'archive_unverified');eq(verify(archiveGrid,manifest,'id','2026-11').error,'archive_unverified');eq(verify(archiveGrid,manifest,'id','2026-12',secret).error,'archive_unverified');
eq(c.q34ReceiptArchiveManifest_(archiveGrid,secret,archiveKey,'id','2026-12','2026-12-10T00:00:00.000Z'),null);
eq(c.q34ReceiptArchiveManifest_(archiveGrid,secret,archiveKey,'id','2026-11',closedAt),null);
eq(c.q34ReceiptArchiveManifest_(archiveGrid,secret,secret,'id','2026-12',closedAt),null);
eq(c.q34ReceiptArchiveManifest_(archiveGrid,secret,archiveKey,'id','2026-12','bad'),null);
eq(c.q34ReceiptArchiveManifest_([jrHead,signed(event(t,'comment',{10:'2027-01-02T00:00:00.000Z'}))],secret,archiveKey,'id','2026-12',closedAt),null);
const promo=run().promotionEvidence;eq(promo.sourceStatus,'unconfirmed');eq(promo.sourceAvailable,false);eq(promo.applied,null);eq(promo.missed,null);eq(promo.rate,null);eq(promo.automaticViolation,false);

console.log('PASS '+n+' Q34 strict receipt analytics assertions');
