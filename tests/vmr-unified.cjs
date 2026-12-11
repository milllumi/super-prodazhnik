const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(process.argv[2]||'.','index.html'),'utf8');
const range = (start,end)=>{
  const a=source.indexOf(start),b=source.indexOf(end,a);
  assert.ok(a>=0&&b>a,start); return source.slice(a,b);
};
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const ctx=vm.createContext({renewedDesign:()=>true,
  SavedSlices:require('../saved-slices'),slicePeriodNames:{},sliceQualityNames:{},Date, esc, window:{innerWidth:1000}, stCol:()=> '#fff', fmt:(x,n=0)=>Number(x).toFixed(n),
  short2:s=>String(s||''), leadTags:()=>'', ST_WARN:80, ST_OK:90, RV_ROWS:[], REV_LOW:80,
  store:{get:()=>''}, DATA:{roleTitle:'ТМ'}, ROLE:'manager', DEMO:false, DEMO_TM:()=>false
});
const tipHelper=source.match(/^const tipA = .*$/m)?.[0];
assert.ok(tipHelper,'runtime chart tooltip helper must exist');
vm.runInContext(
  tipHelper+'\n'+range('const VMR_CR =','function demoVmrGrid()')+
  range('const rvD =','async function loadMyVmr('),ctx);
const official=[{tt:'Тест А',dt:new Date(Date.UTC(2025,11,30)),w:1,scen:'Продажа',tm:'ТМ 1',fio:'Первый',s:40,cr:{1:0},combo:true,inst:false},{tt:'Тест А',dt:new Date(Date.UTC(2026,0,2)),w:1,scen:'Продажа',tm:'ТМ 1',fio:'Первый',s:100,cr:{1:1},combo:true,inst:true}];
const items=[{id:'a',inSalon:true,received:true,tt:'Тест А',date:'02.01.2026',fio:'Первый',score:70,scen:'Продажа',answers:{1:1,'6.3':1},act:'комбо'},{id:'a',inSalon:true,received:true,tt:'Тест А',date:'02.01.2026',fio:'Первый',score:70},{id:'b',inSalon:true,tt:'Тест А',date:'02.01.2026',name:'Автор',fio:'',score:90,scen:'Продажа',answers:{1:0}},{id:'outside',mine:true,tt:'Тест Б',date:'02.01.2026',score:0,scen:'<b>Неизвестный</b>',answers:{'6.3':0}}];
const tm=ctx.vmrMergeRows(official,{tm:true,items},'tm');
const manager=ctx.vmrMergeRows(official,{items},'manager');
const seller=ctx.vmrMergeRows([],{items},'seller');
assert.equal(tm.length,5,'one row per manual ID, official checks retained');
assert.equal(manager.length,4,'a previous shop can be in author history but not manager stats');
assert.equal(seller.length,1,'only personally received manual checks');
assert.equal(ctx.vmrMergeRows(official,{error:'network'},'tm').length,2);
assert.equal(ctx.vmrMergeRows(official,{tm:false,items},'tm').length,2);
assert.equal(tm.find(r=>r.manualId==='b').fio,'','never attribute salon assessment to the author');
assert.equal(tm.find(r=>r.manualId==='a').s,70,'preserve stored score');
assert.equal(tm.find(r=>r.manualId==='a').inst,true);
assert.equal(tm.find(r=>r.manualId==='b').inst,null,'unknown answer is not a negative answer');
assert.equal(tm[0].month,'2025-12');
assert.equal(tm[0].week,'2026-W01');
assert.equal(tm[1].month,'2026-01');
assert.equal(tm[1].week,tm[0].week);
assert.equal(ctx.vmrFiltered(tm,true,false,{src:'manual',y:'2026',m:'2026-01',w:'2026-W01',tt:['Тест А'],sc:'Продажа',fio:'Первый'}).length,1);
ctx.rows=tm;
const html=vm.runInContext("VMRS={tm:'all',y:'2026',m:'2026-01',w:'all',sc:'all',src:'manual',tt:[],fio:'all',reviewAll:true}; anVmr(rows)",ctx);
assert.equal((html.match(/name="src"/g)||[]).length,1,'one shared toolbar has one source filter');
assert.match(html,/Средняя оценка<\/span><div class="vmr-scoreline"><b>53\.3%/);
assert.match(html,/Средняя оценка по месяцам/);
assert.match(html,/ТТ × месяцы/);
assert.match(html,/Где теряются баллы/);
assert.match(html,/Проверки салона без оцениваемого сотрудника/);
assert.match(html,/Ручной замер<\/td>/);
assert.doesNotMatch(html,/<b>Неизвестный<\/b>/);
assert.doesNotMatch(html,/>Автор</);
assert.doesNotMatch(html,/>Отчёт ММБ<\/td>/);
const byWeek=vm.runInContext("VMRS.w='2026-W01'; anVmr(rows)",ctx);
assert.match(byWeek,/по неделям/);
console.log('PASS unified VMR: role scope, role fallback, deduplication, own assessment, year boundaries, source/employee filters, KPI/chart/report cards');
