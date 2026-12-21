const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'};
(async()=>{
 const srv=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
 if(!f.startsWith(root+'/'))throw Error();
 res.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+srv.address().port;
 const br=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{
 for(const [role,w,h,th] of [['tm',320,568,'classic'],['tm',390,744,'pixel']]){
  const cx=await br.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,colorScheme:'dark',reducedMotion:'reduce',serviceWorkers:'block'});
  await cx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await cx.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await cx.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/?landing=1');await p.goto(origin+'/?mobile-test=1',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').tap();await p.locator('[data-demo="'+role+'"]').tap();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().tap();await p.locator('#ngGo').tap();}
  await p.evaluate(n=>{store.set(themeKey(),JSON.stringify({pre:n,scheme:'system',layout:true}));themeLoad();},th);
  const scene=async(label,fn)=>{console.log(JSON.stringify({w,h,th,role,label,...(await fn())}));};
  const go=async tab=>{
    const direct=p.locator('#mnav [data-mt="'+tab+'"]');
    if(await direct.isVisible())await direct.tap();
    else {await p.locator('#mnav [data-mt="__more"]').tap();await p.locator('#msheet.open [data-mt="'+tab+'"]').tap();}
    await p.waitForFunction(t=>WRAP.dataset.tab===t,tab);
  };
  const rotate=async across=>{
    await p.setViewportSize(across?{width:h,height:w}:{width:w,height:h});
    await p.waitForTimeout(760);
  };
  const locate=()=>p.evaluate(()=>({url:location.pathname+location.search+location.hash,tab:document.querySelector('#wrap').dataset.tab,back:history.length}));
  await scene('details-offline',async()=>{
   await p.evaluate(()=>{
    const live=api;
    window.__detailsRequests=0;window.__detailsFault='';
    api=(q,o)=>{
      if(q.action==='tm_report'&&q.name==='details'){
        __detailsRequests++;
        if(__detailsFault==='forbidden')return Promise.resolve({error:'forbidden'});
        if(!navigator.onLine||__detailsFault==='network')return Promise.reject(new TypeError('Fixture is offline'));
      }
      return live(q,o);
    };
   });
   await go('reports');
   const body=p.locator('#rpBody'), card=body.locator('.sd-card').first();
   await card.waitFor();
   const outlets=card.locator('[data-cc-outlets]'),summary=outlets.locator('summary');
   assert.equal(await card.locator('[data-tg]').count(),0);
   if(await summary.isVisible())await summary.tap();
   assert.equal(await outlets.evaluate(e=>e.open),true);
   // Pin an actual non-default day before attempting a refresh.
   const plot=card.locator('svg.cc-plot');
   await plot.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
   const pt=await plot.evaluate(e=>{
     const attrs=e.querySelector('.cc-grid'),l=Number(attrs.getAttribute('x1')),r=Number(attrs.getAttribute('x2')),d=JSON.parse(e.closest('[data-cards-chart]').dataset.cardsChart);
     const t=new DOMPoint(l+(r-l)/d.labels.length*3.5,e.viewBox.baseVal.height/2).matrixTransform(e.getScreenCTM());
     return {x:t.x,y:t.y};
   });
   await p.touchscreen.tap(pt.x,pt.y);
   await card.locator('.cc-chart[data-cc-pinned]').waitFor();
   const pinned=await plot.getAttribute('data-cc-date');
   await cx.setOffline(true);
   await p.evaluate(()=>loadReports(true));
   const note=body.locator('[data-rp-network]');
   await note.locator('time').waitFor();
   assert.ok(await note.getByRole('button',{name:'Повторить'}).isVisible());
   assert.equal(await outlets.evaluate(e=>e.open),true);
   assert.equal(await plot.getAttribute('data-cc-date'),pinned);
   assert.ok(await card.locator('.cc-chart[data-cc-pinned]').isVisible());
   const started=await p.evaluate(()=>__detailsRequests);
   await cx.setOffline(false);
   await note.waitFor({state:'detached'});
   assert.equal(await p.evaluate(()=>__detailsRequests),started+1);
   assert.equal(await outlets.evaluate(e=>e.open),true);
   assert.equal(await plot.getAttribute('data-cc-date'),pinned);
   // An expired snapshot must not reappear; manual retry works even with an online outage.
   await p.evaluate(()=>{reportReadCache.get(reportReadKey('details')).at=Date.now()-120001;__detailsFault='network';loadReports(true);});
   await note.getByText('Не удалось загрузить отчёт.').waitFor();
   assert.equal(await card.count(),0);assert.equal(await note.locator('time').count(),0);
   await p.evaluate(()=>{__detailsFault='';});
   await note.getByRole('button',{name:'Повторить'}).tap();await card.waitFor();
   assert.equal(await note.count(),0);
   // Do not reopen or refresh a hidden report when the network returns.
   await cx.setOffline(true);
   await p.evaluate(()=>loadReports(true));await note.locator('time').waitFor();
   await go('analytics');
   const left=await p.evaluate(()=>__detailsRequests);
   await cx.setOffline(false);await p.waitForTimeout(380);
   assert.equal(await p.evaluate(()=>__detailsRequests),left);
   await go('reports');await card.waitFor();await note.waitFor({state:'detached'});
   // An explicit denial clears the data rather than treating it as a connection failure.
   await p.evaluate(()=>{__detailsFault='forbidden';loadReports(true);});
   await body.getByText('Не удалось загрузить лист (forbidden).').waitFor();
   assert.equal(await card.count(),0);assert.equal(await note.count(),0);
   return {preservedDay:pinned,preservedOutlets:true,autoRetryOnce:true,expiredRemoved:true,manualRetry:true,noBackgroundRetry:true,denialClears:true};
  });
  assert.deepEqual(error,[]);console.log(JSON.stringify({role,w,h,th,errors:error}));await cx.close();
 }
 }finally{await br.close();await new Promise(r=>srv.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
