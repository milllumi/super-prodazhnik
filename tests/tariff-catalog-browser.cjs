const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
   const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+'/'))throw Error();
   res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));
 }catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const executablePath=process.env.CHROMIUM,browser=await chromium.launch({...(executablePath?{executablePath}:{}),args:['--no-sandbox']});
 try{
 for(const width of [1440,390]){
  const c=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block'});await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="tm"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);await p.locator('#siteBoot .sl-screen').waitFor({state:'hidden'});
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.evaluate(()=>{
   const original=api;window.records=[];window.holdDiscovery=true;window.discoveries=[];
   api=(q,o)=>{
     if(q.action.startsWith('tariffs_')){
       records.push({...q,signal:!!o?.signal});
       if(q.view==='discovery'&&q.action==='tariffs_get'&&holdDiscovery){
         return new Promise(resolve=>discoveries.push({resolve,q}));
       }
     }
     return original(q,o);
   };
   window.finishSearch=(error)=>{const a=discoveries.shift();a.resolve(error?{error}:demoTariffs(a.q));};
   setTab('tariffs');
  });
  const host=p.locator('#m-tariffs'),groups=host.locator('select[data-tf-key=group]'),existing=host.locator('select[data-tf-row="2"][data-tf-key=group]'),find=host.locator('#tfFind'),save=host.locator('#tfSave'),note=host.locator('#tfMessage'),search=host.locator('#tfSearch');
  await existing.waitFor();assert.equal(await groups.count(),3);
  assert.deepEqual(await p.evaluate(()=>records.map(({action,view})=>[action,view])),[['tariffs_get','catalog']]);
  assert.equal(await existing.isEnabled(),true);
  await find.click();await p.waitForFunction(()=>discoveries.length===1);
  assert.match(await host.innerText(),/Справочник уже доступен/);
  assert.equal(await existing.isEnabled(),true);
  await existing.selectOption('High Bundle ++ ТП');
  assert.match(await save.innerText(),/\(1\)/);
  await search.fill('Билайн');
  await p.evaluate(()=>finishSearch('sales_tariffs_unavailable'));
  await p.waitForFunction(()=>document.querySelector('#tfMessage').textContent.includes('Не удалось проверить'));
  assert.equal(await search.inputValue(),'Билайн');
  assert.equal(await existing.inputValue(),'High Bundle ++ ТП');
  assert.equal(await save.isEnabled(),true);
  await save.click();await p.waitForFunction(()=>document.querySelector('#tfMessage')?.textContent.includes('Изменения сохранены'));
  const firstWrite=await p.evaluate(()=>records.find(x=>x.action==='tariffs_set'));
  assert.equal(firstWrite.view,'catalog');assert.match(firstWrite.revision,/^catalog:/);assert.equal(firstWrite.signal,true);
  assert.equal(await existing.inputValue(),'High Bundle ++ ТП');assert.equal(await groups.count(),3);
  await find.click();await p.waitForFunction(()=>discoveries.length===1);
  await p.evaluate(()=>finishSearch());
  const virtual=host.locator('select[data-tf-row="-1"][data-tf-key=group]');await virtual.waitFor();
  assert.equal(await virtual.isEnabled(),true);
  await virtual.selectOption('Базовые ТП');
  assert.equal(await find.isDisabled(),true,'refreshing offers cannot change a selected virtual row');
  await save.click();await p.waitForFunction(()=>document.querySelector('#tfMessage')?.textContent.includes('Изменения сохранены'));
  const writes=await p.evaluate(()=>records.filter(x=>x.action==='tariffs_set'));
  assert.equal(writes.length,2);assert.equal(writes[1].view,'discovery');assert.match(writes[1].revision,/^discovery:/);
  assert.match(writes[1].catalogRevision,/^catalog:/);assert.equal(await groups.count(),4);
  await find.click();await p.waitForFunction(()=>discoveries.length===1);
  await p.evaluate(()=>{DATA={...DATA,accessRevision:'changed'};resetTmTools();loadTariffs(false);});
  await existing.waitFor();
  await p.evaluate(()=>finishSearch());
  assert.equal(await virtual.count(),0,'old-scope searches cannot inject offers into the new view');
  assert.deepEqual(error,[]);
  console.log('PASS',width,'initial catalog only, background discovery failed without losing edits, validated existing and virtual edits, search refresh and access invalidation');
  await c.close();
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
