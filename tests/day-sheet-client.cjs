const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const DaySheetCalculator=require('../day-sheet-calculator');
const html=fs.readFileSync('index.html','utf8');
const code=html.slice(html.indexOf('let DAY_SHEET_OWNER='),html.indexOf('function dayComboDraw(d){'));
function test(){
  const reqs=[], owner={canLinks:true}, guest={};
  let activeToken='old';
  const ctx=vm.createContext({
    DATA:owner,store:{get:key=>key==='token'?activeToken:'demo'},
    api:query=>new Promise(resolve=>reqs.push({query,resolve})),DaySheetCalculator,gOn:()=>false,WRAP:{dataset:{tab:'other'}},
  });
  vm.runInContext(code,ctx);
  const open=(section,view=owner)=>ctx.daySheetPlan(owner,view,section);
  const result={status:'ok',format:'inputs-v1',period:'12.2026',asOf:'10.12.2026',day:10,divisor:4,
    weights:Array.from({length:31},(_,i)=>(i+1)/31),
    shops:[{name:'Тест',label:'Тест',directions:{sim:[60,3,[null,0],null]}}]};
  return {reqs,open,guest,result,changeToken:()=>{activeToken='new';}};
}
(async()=>{
  {
    const {open,reqs,result}=test();
    const day=open('dayres'), plan=open('dayplan');
    assert.equal(reqs.length,1,'in-flight shared request');
    reqs[0].resolve({...result,canPlan:true});
    await plan.promise;
    assert.equal(reqs.length,1,'one request for two authorized tabs');
    assert.equal(day.data.shops[0].directions.sim[1].value,4);
    assert.equal(day.data.shops[0].directions.sim[1].verified,false);
    assert.deepEqual(day.data,plan.data);
  }
  {
    const {open,reqs,result,guest}=test();
    const day=open('dayres',guest),plan=open('dayplan',guest);
    assert.equal(reqs.length,2,'guest sections each authorize scope');
    reqs[0].resolve({...result,canPlan:true});reqs[1].resolve({error:'forbidden'});
    await Promise.all([day.promise,plan.promise]);
    assert.ok(day.data);assert.equal(plan.data,null);assert.equal(plan.error,true);
  }
  {
    const {open,reqs,result}=test();
    const day=open('dayres'),plan=open('dayplan');
    reqs[0].resolve({...result,canPlan:false});
    await day.promise;await Promise.resolve();
    assert.equal(reqs.length,2,'plan without server confirmation uses independent request');
    reqs[1].resolve({error:'forbidden'});
    await plan.promise;assert.equal(plan.data,null);
  }
  {
    const {open,reqs,result,changeToken}=test();
    const old=open('dayres');changeToken();const current=open('dayres');
    reqs[0].resolve({...result,canPlan:true});reqs[1].resolve(result);
    await Promise.all([old.promise,current.promise]);
    assert.equal(old.data,null);assert.ok(current.data);
  }
  console.log('PASS client calculator: single request for identical verified scope, guest isolation, denial and session change');
})().catch(err=>{console.error(err);process.exitCode=1;});
