const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try {
  const p=await browser.newPage();await p.setContent('<main id="journal"></main>');
  await p.addScriptTag({path:path.resolve(__dirname,'../receipt-quality.js')});
  await p.evaluate(()=>{
   globalThis.queries=[];globalThis.deny=false;globalThis.transient=false;
   ReceiptQuality.mount(document.querySelector('main'),{valid:()=>true,onAuth:()=>{},
    request:async q=>{queries.push(q);
     if(deny)return {error:'forbidden'};
     if(transient)return {error:'busy'};
     return {...ReceiptQuality.sample(q.filter,q.page),sample:false,filter:q.filter,page:q.page,pages:3,
       reusedSnapshot:!!q.snapshotId,snapshotId:q.refreshSnapshot?'second-id':'first-id'};
    }});
  });
  const title=p.locator('.rq-message');
  await title.getByText('Для проверки изменений',{exact:false}).waitFor();
  await p.getByRole('button',{name:'Дальше'}).click();
  assert.match(await p.locator('[data-rq-page]').innerText(),/2 из 3/);
  await p.getByLabel('Причина').selectOption('shop_unbound');
  await p.getByRole('button',{name:'Обновить'}).click();
  const q=await p.evaluate(()=>queries);
  assert.deepEqual(q[0],{action:'receipt_quality',filter:'all',page:1});
  assert.equal(q[1].snapshotId,'first-id');assert.equal(q[1].page,2);assert.equal(q[2].snapshotId,'first-id');
  assert.equal(q[3].refreshSnapshot,true);assert.equal(q[3].snapshotId,undefined);assert.equal(q[3].filter,'shop_unbound');
  await p.evaluate(()=>{transient=true;});await p.getByRole('button',{name:'Дальше'}).click();
  assert.match(await title.innerText(),/Показан снимок/);assert.equal(await p.getByLabel('Причина').inputValue(),'shop_unbound');
  await p.evaluate(()=>{deny=true;});await p.getByRole('button',{name:'Дальше'}).click();
  assert.match(await title.innerText(),/только ТМ/);assert.equal(await p.locator('.rq-record').count(),0);
  assert.equal(await p.evaluate(()=>queries.length),6,'no second live fallback after denial');
  console.log('PASS snapshot browser: token reused, explicit live refresh preserves selection, transient and denied responses');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
