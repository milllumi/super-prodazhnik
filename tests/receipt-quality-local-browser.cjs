const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');
const source=path.resolve(__dirname,'../receipt-quality.js');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{
 for(const width of [320,1440]){
 const page=await browser.newPage({viewport:{width,height:820}});
 const mount=async partial=>{
  await page.setContent('<main id="journal"></main>');
  await page.addScriptTag({path:source});
  await page.evaluate(partial=>{
   window.calls=[];window.pending=[];window.wall=Date.now();Date.now=()=>wall;window.current=true;window.auth=0;
   const opts=ReceiptQuality.sample(), stamp=new Date(wall).toISOString();
   const counts=JSON.parse(JSON.stringify(opts.counts));counts.line_incomplete={receipts:0,lines:0};
   window.base={...opts,sample:false,at:stamp,sourceView:'sheet',importStatus:{status:'legacy'},truncated:false,snapshotId:'one',matched:4,counts};
   if(partial)Object.assign(base,{pages:3,matched:111,rows:base.rows.slice(0,2)});
   ReceiptQuality.mount(document.querySelector('main'),{valid:()=>current,onAuth:()=>auth++,
      request:q=>{calls.push(q);if(calls.length===1)return Promise.resolve(base);return new Promise(resolve=>pending.push(resolve));}});
  },partial);
  await page.locator('.rq-record').first().waitFor();
 };
 const reason=page.getByLabel('Причина');
 const records=page.locator('.rq-record');
 const msg=page.locator('.rq-message');
 const calls=()=>page.evaluate(()=>window.calls);
 await mount(false);
 await reason.selectOption('employee_unbound');
 assert.equal(await records.count(),1,'first switch completes before delayed recheck');
 assert.match(await records.first().innerText(),/ДЕМО-3105/);
 assert.equal(await page.locator('[aria-busy="true"]').count(),0);
 assert.equal(await reason.evaluate(el=>document.activeElement===el),true);
 await reason.selectOption('employee_missing');
 assert.equal(await records.count(),1);
 await reason.selectOption('line_incomplete');
 assert.equal(await records.count(),1,'all actually received rows, not server counts, are used for complete snapshots');
 assert.equal((await calls()).length,2,'rapid filters coalesce one recheck');
 assert.deepEqual((await calls())[1],{action:'receipt_quality',filter:'all',page:1,snapshotId:'one'});
 await page.evaluate(()=>{wall+=21000; pending.shift()({...base,rows:[],matched:0,at:new Date(wall).toISOString(),snapshotId:'two'});});
 await page.getByText('По этой причине расхождений нет.',{exact:true}).waitFor();
 assert.equal(await reason.inputValue(),'line_incomplete');
 assert.equal(await records.count(),0);
 await reason.selectOption('employee_unbound');
 assert.equal((await calls()).length,3);
 await page.evaluate(()=>pending.shift()({error:'forbidden'}));
 await msg.getByText('Журнал доступен только ТМ.',{exact:true}).waitFor();
 assert.equal(await reason.count(),0,'background denial evicts all report data');
 assert.equal(await records.count(),0);
 assert.equal(await page.getByRole('button',{name:'Обновить'}).isDisabled(),true);
 await page.close();

 const p=await browser.newPage({viewport:{width,height:820}});
 await p.setContent('<main></main>');
 await p.addScriptTag({path:source});
 await p.evaluate(()=>{
   window.calls=[];window.pending=[];window.wall=Date.now();Date.now=()=>wall;
   const s=ReceiptQuality.sample(), counts={...s.counts,line_incomplete:{receipts:0,lines:0}};
   window.base={...s,sample:false,sourceView:'sheet',snapshotId:'partial-page',importStatus:{status:'legacy'},truncated:false,
     at:new Date(wall).toISOString(),counts,pages:3,matched:110,rows:s.rows.slice(0,2)};
   ReceiptQuality.mount(document.querySelector('main'),{valid:()=>true,onAuth:()=>{},request:q=>{calls.push(q);
    if(calls.length===1)return Promise.resolve(base);return new Promise(resolve=>pending.push(resolve));}});
 });
 const f=p.getByLabel('Причина');
 await f.selectOption('line_incomplete');
 await p.getByText('По этой причине расхождений нет.',{exact:true}).waitFor();
 await f.selectOption('employee_unbound');
 assert.equal(await p.evaluate(()=>calls[2].filter),'employee_unbound','partial lists use server for nonzero filters');
 assert.equal(await p.evaluate(()=>calls[2].snapshotId),'partial-page');
 await p.evaluate(()=>{const bg=pending.shift(),fg=pending.shift();fg({...base,filter:'employee_unbound',rows:[base.rows[0]],pages:1,matched:1});
  bg({...base,at:new Date(wall+10).toISOString(),snapshotId:'late-answer'});});
 await p.locator('.rq-record').first().waitFor();
 assert.equal(await f.inputValue(),'employee_unbound','late recheck cannot overwrite an explicit selection');
 await p.getByRole('button',{name:'Обновить'}).click();
 assert.deepEqual(await p.evaluate(()=>calls[3]),{action:'receipt_quality',filter:'employee_unbound',page:1,refreshSnapshot:true});
 await p.evaluate(()=>{wall+=5000;pending.shift()({...base,filter:'employee_unbound',snapshotId:'second',at:new Date(wall).toISOString(),rows:[base.rows[0]],pages:1,matched:1});});
 await p.getByRole('button',{name:'Обновить'}).isEnabled();
 await p.evaluate(()=>{wall+=61000;});
 await f.selectOption('line_incomplete');
 assert.equal(await p.evaluate(()=>calls[4].filter),'line_incomplete','expired snapshot cannot answer even an old zero');
 await p.evaluate(()=>pending.shift()({error:'busy'}));
 await p.locator('.rq-message').getByText('Показан снимок',{exact:false}).waitFor();
 await p.close();
 console.log('PASS '+width+'px: instant known filters, missing rows use server, guarded refresh, expiry and denial');
 }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
