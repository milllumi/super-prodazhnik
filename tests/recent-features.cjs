const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(process.argv[2]||'.','index.html'),'utf8');
const range = (start,end)=>{
  const a=source.indexOf(start),b=source.indexOf(end,a);
  assert.ok(a>=0&&b>a,start); return source.slice(a,b);
};
let token = 'userA', call;
const context = vm.createContext({console,store:{get:()=>token},api:()=>call, ROLE:"manager", DATA:{}, DEMO_TM:()=>false, ATTR:null, TASK_RECEIPTS:null, NEWS:null, MYVMR:null,ANCACHE:{},REV_LOW:80,taskReviewCache:()=>[]});
vm.runInContext(
  range('let MANUAL = null','const mvFmt')+
  range('const mvCredit =', 'const MV_MON =')+
  range('let MANUAL_REQ = null','async function loadManualVmr')+
  range('function tasksCounts()', 'function tasksRefresh()')+
  range('const taskPendingNews =', 'async function tasksOpen()'), context);
async function run(){
  const evalIn = s=>vm.runInContext(s,context);
  assert.equal(evalIn("manualDate(new Date('2026-12-05T21:15:00Z'))"),'06.12.2026');
  assert.equal(evalIn("mvDateKey('31.10.2026') < mvDateKey('01.11.2026')"),true);
  assert.equal(evalIn("mvStat([{answers:{'6.3':1}},{answers:{'6.3':0}},{answers:{}}],mvCredit).p"),50);
  assert.equal(evalIn("MVLIST=[{date:'01.11.2025'},{date:'01.11.2026'}]; MVF.m='2026-11'; mvFiltered().length"),1);
  evalIn("MVF.m='all'; MVLIST=[];");
  assert.equal(evalIn("taskPendingNews({canModerate:true,items:[{status:'на модерации'},{status:'опубликовано'}]}).length"),1);
  assert.equal(evalIn("taskPendingNews({canModerate:false,items:[{status:'на модерации'}]}).length"),0);
  let resolve;
  call = new Promise(r=>resolve=r);
  const old = evalIn('manualEnsure()');
  assert.equal(evalIn('manualEnsure()'),old);
  token='userB'; evalIn('MANUAL = null; MANUAL_REQ = null; MVLIST = []');
  const d=evalIn('manualDate()');
  call = Promise.resolve({key:'b',items:[{date:d,key:'someone-else'},{date:'31.10.2026'},{date:'01.11.2026'}]});
  await evalIn('manualEnsure()');
  resolve({key:'a',items:[{date:d,key:'a'}]}); await old;
  assert.equal(evalIn('MANUAL.key'),'b');
  assert.equal(evalIn('tasksCounts().vmr'),1,'a colleague’s entry does not complete the task');
  assert.equal(evalIn("MVLIST.findIndex(r=>r.date==='01.11.2026') < MVLIST.findIndex(r=>r.date==='31.10.2026')"),true);
  evalIn("MVLIST.push({date:manualDate(),key:'b'})");
  assert.equal(evalIn('tasksCounts().vmr'),0);
  evalIn('MANUAL=null; MVLIST=[];');
  call = Promise.reject(new Error('offline'));
  assert.equal((await evalIn('manualEnsure()')).error,'net');
  assert.equal(evalIn('MANUAL'),null);
  call = Promise.resolve({key:'b',items:[]});
  assert.equal((await evalIn('manualEnsure()')).key,'b');
  console.log('PASS Moscow day, chronological order, moderation, ownership, session isolation and retry');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
