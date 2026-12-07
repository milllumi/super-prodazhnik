const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{
 for(const width of [320,1440]){
 const page=await browser.newPage({viewport:{width,height:820}});
 const mount=async flavor=>{
  await page.goto('data:text/html,%3Cmain%20id%3D%22journal%22%3E%3C%2Fmain%3E');
  await page.addScriptTag({path:path.resolve(__dirname,'../receipt-quality.js')});
  await page.evaluate(f=>{
   const s=ReceiptQuality.sample(),now=Date.now(),time=new Date(now).toISOString();
   window.calls=[];window.pending=[];window.auth=0;
   window.base={...s,sample:false,at:new Date(now-15*60000).toISOString(),sourceView:'sheet',importStatus:{status:'legacy'},
      truncated:false,matched:s.rows.length,fromPrepared:true};
   if(f==='stale')base.preparedStale=true;
   else Object.assign(base,{snapshotId:'current-prepared',verifiedAt:time});
   ReceiptQuality.mount(document.querySelector('main'),{valid:()=>true,onAuth:()=>auth++,
      request:q=>{calls.push(q);if(calls.length===1)return Promise.resolve(base);return new Promise(resolve=>pending.push(resolve));}});
  },flavor);
 };
 await mount('stale');
 const msg=page.locator('.rq-message'), filter=page.getByLabel('Причина');
 await msg.getByText('Проверяем актуальность…',{exact:false}).waitFor();
 await page.locator('.rq-record').first().waitFor();
 assert.equal(await page.locator('[aria-busy="true"]').count(),0);
 assert.deepEqual(await page.evaluate(()=>calls),[
   {action:'receipt_quality',filter:'all',page:1,preparedView:true},
   {action:'receipt_quality',filter:'all',page:1,refreshSnapshot:true}
 ]);
 await filter.selectOption('employee_unbound');
 assert.equal(await page.locator('.rq-record').count(),1);
 assert.equal(await page.evaluate(()=>calls.length),2,'stale-date local filter does not start a parallel rebuild');
 assert.match(await msg.innerText(),/Проверяем актуальность/);
 await page.evaluate(()=>{
   const {preparedStale,fromPrepared,...data}=base;
   pending.shift()({...data,at:new Date().toISOString(),snapshotId:'fresh',matched:0,rows:[]});
 });
 await page.getByText('По этой причине расхождений нет.',{exact:true}).waitFor();
 assert.equal(await filter.inputValue(),'employee_unbound');
 assert.doesNotMatch(await msg.innerText(),/Проверяем актуальность/);
 await mount('stale');
 await msg.getByText('Проверяем актуальность…',{exact:false}).waitFor();
 await page.evaluate(()=>pending.shift()({error:'auth'}));
 await msg.getByText('Сессия истекла. Войдите снова.',{exact:true}).waitFor();
 assert.equal(await page.locator('.rq-record').count(),0);
 assert.equal(await page.evaluate(()=>auth),1);
 await mount('stale');
 await msg.getByText('Проверяем актуальность…',{exact:false}).waitFor();
 await page.evaluate(()=>pending.shift()({error:'busy'}));
 await msg.getByText('Показан снимок от',{exact:false}).waitFor();
 await msg.getByText('Сейчас идёт запись выгрузки.',{exact:false}).waitFor();
 assert.doesNotMatch(await msg.innerText(),/Проверяем актуальность/);
 await filter.selectOption('employee_unbound');
 assert.equal(await page.evaluate(()=>calls[2].filter),'employee_unbound','failed verification disables old local answers');
 await mount('exact');
 await msg.getByText('Изменения проверены',{exact:false}).waitFor();
 assert.equal(await page.evaluate(()=>calls.length),1,'verified prepared view does not immediately rebuild');
 await filter.selectOption('employee_unbound');
 assert.equal(await page.locator('.rq-record').count(),1,'separate verification time allows immediate filters on the preserved scan timestamp');
 assert.equal(await page.evaluate(()=>calls[1].snapshotId),'current-prepared');
 await page.close();
 console.log('PASS '+width+'px: prepared journal shown early, stale state labelled, no wait on local filter, auth cleanup and failure fallback');
 }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
