const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
(async()=>{
 const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'};
 const server=http.createServer(async(req,res)=>{try{
   const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
   if(!f.startsWith(root+'/'))throw Error();
   res.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));
 }catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const executablePath=process.env.CHROMIUM,browser=await chromium.launch({...(executablePath?{executablePath}:{}),args:['--no-sandbox']});
 try{
 for(const [role,width,pre,scheme] of [['tm',1440,'style','light'],['manager',390,'pixel','dark'],['seller',390,'comic','light']]){
  const c=await browser.newContext({viewport:{width,height:820},colorScheme:scheme,serviceWorkers:'block'});await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),errors=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>errors.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="'+role+'"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.evaluate(([pre,scheme])=>{store.set(themeKey(),JSON.stringify({pre,scheme,layout:true}));themeLoad();},[pre,scheme]);
  await p.locator('#siteBoot .sl-screen').waitFor({state:'hidden'});
  await p.evaluate(()=>{
   const original=api;
   window.hold=new Set();window.requested=[];window.pending=[];
   api=(q,o)=>{
    const k=q.action+(q.name?':'+q.name:'');
    if(!hold.has(k))return original(q,o);
    requested.push(k);
    return new Promise(resolve=>pending.push({k,finish:kind=>resolve(kind==='error'?{error:'fixture-offline'}:original(q,o))}));
   };
   window.release=(kind,k)=>{for(const x of pending.splice(0))if(!k||x.k===k)x.finish(kind);else pending.push(x);};
  });
  const held=keys=>p.evaluate(keys=>{hold=new Set(keys);requested=[];},keys);
  const visit=async(tab)=>p.evaluate(tab=>{setTab(tab);},tab);
  const mark=(key,within='')=>p.locator(within+' [data-sl-report="'+key+'"]:visible').first();
  const inspect=async(key,within='')=>{
    const loc=mark(key,within);await loc.waitFor();
    assert.equal(await loc.locator('.sl-mark use').getAttribute('href'),'#lg');
    assert.match(await loc.locator('[role=status]').getAttribute('class'),new RegExp('sl-'+pre+'$'));
    assert.equal(await loc.evaluate(e=>e.classList.contains('sl-dark')),scheme==='dark');
    assert.ok(await loc.locator('.sl-status').innerText());
    assert.ok(await loc.locator('[role=status]').evaluate(e=>e.getAnimations({subtree:true}).length>0));
    assert.equal(await p.locator('#app').getAttribute('inert'),null);
    assert.equal(await p.locator('#siteBoot .sl-screen:visible').count(),0);
    return loc;
  };
  const settle=async(loc,kind='error')=>{
    await p.evaluate(k=>{hold.clear();release(k);},kind);
    await loc.waitFor({state:'hidden'});
  };
  const route=async(tab,key,actions,within='#m-'+tab)=>{
   await held(actions);await visit(tab);const loader=await inspect(key,within);await settle(loader);
   assert.ok(await p.evaluate(()=>requested.length>0),tab+' performed a read');
   console.log('PASS',role,'pending and cleanup',tab,key);
  };
  if(role==='tm'){
   await held(['tm_report:details','tm_report:sim','recon_get']);
   await visit('reports');const details=await inspect('details','#m-reports');
   assert.match(await details.locator('.sl-status').innerText(),/Проверяем доступ/);
   await p.locator('#m-reports [data-rp=sim]').click();const sim=await inspect('sim','#m-reports');
   await p.evaluate(()=>release('error','tm_report:details'));
   assert.equal(await sim.isVisible(),true,'Stale Details response never hides SIM');
   await p.locator('#btnRefresh').click();await inspect('sim','#m-reports');
   await p.locator('#m-reports [data-rp=recon]').click();await settle(await inspect('recon','#m-reports'));
   console.log('PASS tm reports: Details → SIM → refresh → Reconciliation, stale result ignored');
   await route('dl','dl',['tm_report:dl']);
   await held(['dl_bonus']);await p.locator('#m-dl [data-dlv=bonus]').click();await settle(await inspect('dlbonus','#m-dl'));
   await route('cards','cards',['cards_get']);
   await route('vmr','vmr',['tm_report:vmr','vmr_manual_get']);
   await route('attach','attach',['attach']);
   await route('auth','auth',['auth_log']);
   await route('access','access',['grants_get']);
   await route('links','links',['links_get']);
   await held(['data']);await visit('pivot');
   await p.locator('#m-pivot h1').getByText('Сводная таблица').waitFor();
   assert.equal(await p.evaluate(()=>requested.length),0,'Recently authorized sales aggregate has no duplicate API call');
   await p.evaluate(()=>{loadPivot(true);});await settle(await inspect('pivot','#m-pivot'));
   await p.evaluate(()=>{LAST=0;});
   await route('pivot','pivot',['data']);
   await route('tariffs','tariffs',['tariffs_get']);
   await route('receiptquality','receiptquality',['receipt_quality']);
   await held(['receipt_quality']);
   await p.locator('#m-receiptquality button').filter({hasText:'Обновить'}).first().click();
   await settle(await inspect('receiptquality','#m-receiptquality'));
   await route('tmbonus','tmbonus',['tm_sheets','tm_report:vmr']);
   await held(['tm_report:dl','tm_report:sim']);
   await visit('analytics');
   assert.equal(await p.locator('#m-analytics .an4-headline').isVisible(),true);
   await p.locator('#m-analytics [data-an-tab=staff]').click();await inspect('analytics','#anContrib');
   await p.locator('#m-analytics [data-an-tab=sim]').click();await settle(await inspect('analytics','#anSim'));
   await held(['tm_report:summary']);
   await p.evaluate(()=>{DAYMODE='month';DYP.full=true;setTab('dayres');});
   await settle(await inspect('dayres','#m-dayres'));
   await held(['tm_report:vmr','vmr_manual_get']);
   await p.evaluate(()=>{delete ANCACHE.vmrStats;});
   await visit('pulse');
   assert.equal(await mark('pulse','#m-pulse').count(),0,'Pulse landing uses available data');
   await p.locator('#wpVmrFilter summary').click();await settle(await inspect('pulse','#m-pulse'));
   for(const tab of ['results','days','forecast','diag','summary']){
     await visit(tab);assert.equal(await p.locator('.pane:not([hidden]) [data-sl-report]:visible').count(),0,'preloaded '+tab);
   }
   await held(['data']);await p.locator('#btnRefresh').click();await settle(await inspect('summary'));
  }else if(role==='manager'){
   await route('cards','cards',['cards_get']);
   await route('recon','recon',['recon_get']);
   await route('dl','dl',['tm_report:dl']);
   await route('teambonus','teambonus',['dl_bonus']);
   await route('vmr','vmr',['vmr_mine','vmr_manual_get']);
   await route('attach','attach',['attach']);
   await visit('analytics');assert.equal(await mark('analytics','#m-analytics').count(),0,'Manager pace uses loaded data');
   for(const tab of ['results','days','forecast','dayres']){
     await visit(tab);assert.equal(await p.locator('.pane:not([hidden]) [data-sl-report]:visible').count(),0,'preloaded '+tab);
   }
  }else{
   await route('attach','attach',['attach'],'#attc');
   await held(['vmr_mine','vmr_manual_get']);await visit('vmr');
   const vmrPending=p.locator('#vmrc #vmrWarning');
   await vmrPending.waitFor();
   await p.waitForFunction(()=>requested.includes('vmr_mine')&&requested.includes('vmr_manual_get'));
   if(await mark('vmr','#vmrc').count())await inspect('vmr','#vmrc');
   else assert.match(await vmrPending.innerText(),/предыдущей полной загрузки/);
   await p.evaluate(()=>{hold.clear();release('error');});
   await p.waitForFunction(()=>!document.querySelector('#vmrc [data-sl-report=vmr]')&&!document.querySelector('#vmrc #vmrWarning')?.textContent.includes('ожидаем'));
   console.log('PASS seller cold loader or warm snapshot and revalidation vmr');
   for(const tab of ['main','point','bonus','rating']){
     await visit(tab);assert.equal(await p.locator('[data-sl-report]:visible').count(),0,'preloaded '+tab);
   }
  }
  await held(['vmr_manual_get']);
  await p.evaluate(()=>{TASK_TAB='vmr';MANUAL=null;tasksOpen();});
  await settle(await inspect('vmrmanual','#tasksModal'));
  if(role!=='seller'){
    await held(['attach_tasks']);
    await p.locator('#tasksModal [data-tk=att]').click();
    const load=await inspect('receipts','#tasksModal');
    assert.equal(await load.locator('.sl-surface').evaluate(e=>getComputedStyle(e).minBlockSize),'220px');
    assert.equal(await p.locator('#tkX').isVisible(),true);
    await settle(load);
  }
  await p.locator('#tkX').click();
  if(role!=='seller'){
    await held(['receipt_dashboard']);await visit('attach-analytics');
    const card=await inspect('attdash','#m-attach');
    assert.equal(await card.locator('.sl-surface').evaluate(e=>getComputedStyle(e).minBlockSize),'220px');
    assert.equal(await p.locator('#m-attach [data-attach-subpage=overview]').isVisible(),true);
    await settle(card);
  }
  await held(['news_list']);await p.evaluate(()=>{NEWS=null;setTab('news');});await settle(await inspect('news','#newsView'));
  assert.deepEqual(errors,[]);
  console.log('PASS coverage',role,'network vs already available routes');
  await c.close();
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
