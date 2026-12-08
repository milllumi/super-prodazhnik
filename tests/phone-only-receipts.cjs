const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname,'..');
const backend = fs.readFileSync(path.join(root,'Code.gs'),'utf8');
const frontend = fs.readFileSync(path.join(root,'index.html'),'utf8');
const alice = {roleTitle:'ПТТ', key:'тестова алина игоревна',name:'Тестова Алина Игоревна'};
const bob = {roleTitle:'ПТТ', key:'тестов александр сергеевич',name:'Тестов Александр Сергеевич'};
const tm = {roleTitle:'ТМ', manager:true,key:'примеров степан',name:'Примеров Степан'};
const rtt = {roleTitle:'РТТ', manager:true,key:'полев иван',name:'Полев Иван'};
const access = [alice,bob,tm,rtt];
const A = 'Салон А', B='Салон Б';
const mk = (c,over={}) => Object.assign({c,g:'Телефоны и планшеты',n:'Смартфон тестовый',s:A,e:alice.name,d:'02.12.2026',q:1,k:8000,h:11,mi:5,p:'Карта'},over);
const extra = (name,group,k=500,q=1)=>({n:name,g:group,k,q});
const rows = [
  mk('one'),
  mk('sim'), mk('sim',extra('SIM','Сим-карты',0)),
  mk('cheap-addon'), mk('cheap-addon',extra('Кабель','Аксессуары',90)),
  mk('unknown'), mk('unknown',{...extra('Новый товар','нет'),e:bob.name}),
  mk('blank'), mk('blank',extra('Неопознанный товар','',500)),
  mk('tablet-only',{n:'Apple iPad mini'}),
  mk('with-tablet'), mk('with-tablet',{n:'Samsung Galaxy Tab'}),
  mk('multi'), mk('multi',{n:'Кнопочный телефон',q:2,k:1800}),
  mk('cheap-phone',{n:'Мобильный телефон',k:999}),
  mk('legacy'), mk('legacy-other',{s:B}),
  mk('dupe'), mk('dupe',{d:'03.12.2026'}),
  mk('return-extra'),mk('return-extra',extra('Возврат плёнки','Аксессуары',-250,-1)),
  mk('shared'),mk('shared',{e:bob.name,k:9900}),
  mk('unknown-no-name'),
];
const adjustment = mk('unknown-no-name',{n:'',g:'',q:1,k:0});
const c = vm.createContext({console, Utilities:{formatDate:()=> '06.12.2026 10:00'}, LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})}});
vm.runInContext(backend,c);
const notices=[];
const scope = new Map([[tm.key,new Set([A.toLowerCase(),B.toLowerCase()])],[rtt.key,new Set([A.toLowerCase()])]]);
Object.assign(c,{cached_:(_k,_t,fn)=>fn(),cacheDrop_:()=>{},notifyMany_:(_s,list)=>notices.push(...list),readAccess_:()=>access,readAccessRaw_:()=>access,
  sessionUser_:(_s,t,auth)=>{if(auth)auth.access=access;return {tm,rtt,alice,bob}[t]},kpiShops_:()=>({[rtt.key]:[A]}),salesRows_:()=>({rows,unnamed:[adjustment]}),
  attTaskBindings_:()=>({allowed:scope,tmOf:new Map([[A.toLowerCase(),tm.key],[B.toLowerCase(),tm.key]])})});
const comments=[[],['legacy',alice.key,alice.name,alice.roleTitle,A,'Старый комментарий','03.12.2026 13:15','на проверке','',''],['dupe',alice.key,alice.name,alice.roleTitle,A,'Нельзя приписывать обоим датам','03.12.2026 13:15','на проверке','','']];
const sh={getMaxColumns:()=>26,getLastRow:()=>comments.length, getDataRange:()=>({getDisplayValues:()=>comments.map(r=>r.slice())}),
  getRange(r,i,rows,cols){return {getDisplayValues:()=>comments.slice(r-1,r-1+rows).map(v=>Array.from({length:cols},(_,k)=>v[i+k-1]||'')),setNumberFormat(){return this;},setValues(arr){arr.forEach((v,j)=>v.forEach((val,k)=>{(comments[r+j-1] ||= [])[i+k-1]=val;}));}};}};
c.ss_=()=>({getSheetByName:()=>sh});
const report = t=>c.attachReport_({token:t});
const tmRep=report('tm'), codes = new Set(tmRep.taskChecks.map(x=>x.c));
assert.deepEqual([...codes].sort(),['cheap-phone','dupe','legacy','legacy-other','multi','one','return-extra','shared']);
assert.equal(tmRep.taskChecks.find(x=>x.c==='multi').ph.q,3);
assert.equal(tmRep.taskChecks.find(x=>x.c==='shared').ph.q,2);
assert.equal(report('alice').taskChecks.find(x=>x.c==='shared').ph.k,8000);
assert.deepEqual([...report('bob').taskChecks.map(x=>x.c)],['shared']);
assert.ok(report('rtt').taskChecks.every(x=>x.s===A));
assert.equal(tmRep.taskChecks.filter(x=>x.c==='dupe').length,2);
assert.equal(tmRep.taskChecks.filter(x=>x.c==='dupe' && tmRep.taskComments[x.id]).length,0);
const historic=tmRep.taskChecks.find(x=>x.c==='legacy'), fresh=tmRep.taskChecks.find(x=>x.c==='cheap-phone');
assert.equal(tmRep.taskComments[historic.id].text,'Старый комментарий');
assert.equal(tmRep.comments.legacy.text,'Старый комментарий');
assert.equal(c.attComment_({token:'alice',check:historic.id,text:'Попытка повторения'}).error,'exists');
assert.equal(c.attComment_({token:'bob',check:fresh.id,text:'Не свой чек'}).error,'forbidden');
assert.equal(c.attComment_({token:'alice',check:'sim',text:'Чек с дополнительной строкой'}).error,'forbidden');
assert.equal(c.attConfirm_({token:'rtt',check:historic.id}).error,'forbidden');
assert.equal(c.attConfirm_({token:'tm',check:historic.id}).comment.ok,true);
assert.equal(c.attComment_({token:'alice',check:fresh.id,text:'Тест причины',reason:'invalid-promo'}).error,'bad_value');
const beforeMissing=comments.length;
assert.equal(c.attComment_({token:'alice',check:fresh.id,text:'Старый клиент без причины'}).error,'reason_required');
assert.equal(comments.length,beforeMissing);
assert.equal(c.attComment_({token:'alice',check:fresh.id,text:'Отправлен комментарий',reason:'promoUnaware'}).comment.reason,'promoUnaware');
assert.equal(report('alice').taskComments[fresh.id].reason,'promoUnaware');
assert.deepEqual(notices.filter(x=>x.kind==='attc').map(x=>x.to),[alice.key,tm.key]);
assert.equal(c.attConfirm_({token:'tm',check:fresh.id}).comment.ok,true);
assert.equal(report('alice').taskComments[fresh.id].ok,true);
assert.equal(c.attConfirm_({token:'tm',check:fresh.id}).error,'locked');
assert.equal(c.attTaskChecks_(Array.from({length:5001},(_,i)=>mk('bulk'+i)),tm,{scope:'tt',shops:new Set([A.toLowerCase()])}).length,5001);
assert.ok(tmRep.checks.some(x=>x.c==='sim')); // срез аналитики прежний
console.log('PASS phone-only server: full receipts, quantity, role scope, reused numbers, legacy status, comments, 5001 checks');

const source=frontend.slice(frontend.indexOf('async function tasksBodyAtt('),frontend.indexOf('async function tasksBodyRev('));
let clicks={}, rendered;
const host={scrollTop:0,querySelector(q){return q==='[data-att-more]'&&rendered.includes('data-att-more')?{addEventListener:(_evt,fn)=>{clicks.more=fn;}}:null;},querySelectorAll:()=>[]};
Object.defineProperty(host,'innerHTML',{set:x=>{rendered=x;},get:()=>rendered});
const data={checks:[],scope:'all',taskScope:'tt',taskBound:true,taskChecks:Array.from({length:165},(_,i)=>({id:'r'+i,c:'r'+i,d:'02.12.2026',s:A,e:'Тест',ph:{n:'Телефон',k:1234,q:1}})),taskComments:{r0:{ok:true},r1:{ok:false}}};
let response=data;
const ui=vm.createContext({renewedDesign:()=>true,SavedSlices:require('../saved-slices'),SLICE_RECEIPTS:{},slicePeriodNames:{},sliceReceiptNames:{},localStorage:{},sliceIdentity:()=>'',attIso:()=>'',TASK_RECEIPTS:null,host,store:{get:()=>''},taskActive:()=>true,tasksRefresh:()=>{},
  api:async()=>response,reportWait:()=>'',atTime:()=>'', mvDateKey:()=>'',fmt:String,rub:String,esc:String,rpShort:String,attQuick:()=>{}});
vm.runInContext(source,ui);
(async()=>{
  await vm.runInContext('tasksBodyAtt(host)',ui);
  assert.match(rendered, /80 из 165/);
  await clicks.more();
  assert.match(rendered,/160 из 165/);
  await clicks.more();
  assert.match(rendered,/data-atc="r164"/);
  assert.doesNotMatch(rendered,/data-att-more/);
  assert.match(rendered, /подтверждён/);
  assert.match(rendered, /на проверке/);
  ui.TASK_RECEIPTS=null; response={error:'bad_request'};
  await vm.runInContext('tasksBodyAtt(host)',ui);
  assert.match(rendered,/после обновления сервера/);
  console.log('PASS phone-only UI: every page accessible, statuses shown, legacy backend is distinguishable');
})().catch(err=>{console.error(err);process.exitCode=1;});
