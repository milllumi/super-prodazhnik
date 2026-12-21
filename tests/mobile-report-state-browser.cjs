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
 for(const [role,w,h,th] of [['tm',320,568,'classic'],['tm',390,744,'pixel'],['seller',390,744,'comic']]){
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
  if(role==='tm'){
   await scene('reports-rotate',async()=>{
    await go('reports');
    const card=p.locator('#m-reports .sd-card').first(),plot=card.locator('.cc-plot');
    await plot.waitFor();
    const summary=card.locator('[data-cc-outlets]>summary');
    // Open the salon summary, then select a day that is not the default.
    assert.equal(await card.locator('[data-tg]').count(),0);
    if(await summary.isVisible())await summary.tap();
    const val=()=>card.evaluate(e=>({tab:document.querySelector('#wrap').dataset.tab,title:e.querySelector('h2').textContent.trim(),open:String(e.querySelector('[data-cc-outlets]').open),pinned:e.querySelector('[data-cards-chart]').hasAttribute('data-cc-pinned'),day:e.querySelector('.cc-plot').dataset.ccDate,recent:JSON.parse(e.querySelector('[data-cards-chart]').dataset.cardsChart).recent,overflow:document.documentElement.scrollWidth>innerWidth+1}));
    await plot.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
    const pt=await plot.evaluate(e=>{
     const attrs=e.querySelector('.cc-grid'),l=Number(attrs.getAttribute('x1')),r=Number(attrs.getAttribute('x2')),d=JSON.parse(e.closest('[data-cards-chart]').dataset.cardsChart);
     const t=new DOMPoint(l+(r-l)/d.labels.length*3.5,e.viewBox.baseVal.height/2).matrixTransform(e.getScreenCTM());
     return {x:t.x,y:t.y};
    });
    await p.touchscreen.tap(pt.x,pt.y);
    await card.locator('.cc-chart[data-cc-pinned]').waitFor();
    const before=await val();
    await rotate(true);await plot.waitFor();const landscape=await val();
    await rotate(false);await plot.waitFor();const portrait=await val();
    assert.equal(before.open,'true');assert.equal(before.pinned,true);
    assert.deepEqual(landscape,before,'portrait → landscape preserves the selected day and open detail');
    assert.deepEqual(portrait,before,'landscape → portrait preserves the same report state');
    return {before,landscape,portrait};
   });
   await scene('analytics-rotate-and-return',async()=>{
    await go('analytics');
    await p.locator('[data-an-tab=staff]').tap();
    const selector=p.locator('#anContrib select[data-anc]');
    await selector.selectOption('acc');
    const val=async()=>({tab:await p.locator('[data-an-tab][aria-selected=true]').getAttribute('data-an-tab'),dir:await selector.inputValue()});
    const before=await val();
    await rotate(true);const landscape=await val();
    await rotate(false);const portrait=await val();
    await go('results');await go('analytics');
    const revisited=await val();
    return {before,landscape,portrait,revisited};
   });
   await scene('cards-rotate-and-return',async()=>{
    await go('cards');await p.locator('[data-cpg=emp]').tap();
    const pressed=p.locator('#m-cards [data-cpg=emp][aria-pressed=true]');
    await pressed.waitFor();
    await rotate(true);const landscape=await pressed.count();
    await rotate(false);const portrait=await pressed.count();
    await go('results');await go('cards');const revisited=await pressed.count();
    return {landscape,portrait,revisited};
   });
   await scene('tm-browser-back',async()=>{
    await go('analytics');const analytics=await locate();
    await go('cards');const cards=await locate();
    const state=await p.evaluate(()=>history.state?.spTmNav);
    assert.equal(state.route,'cards');
    assert.deepEqual(Object.keys(state).sort(),['id','route']);
    await p.goBack({waitUntil:'domcontentloaded'});await p.waitForFunction(()=>WRAP.dataset.tab==='analytics');
    const back=await locate();
    assert.equal(back.url,cards.url,'browser Back stays in the work app');
    assert.equal(await p.locator('[data-an-tab=staff]').getAttribute('aria-selected'),'true');
    assert.equal(await p.locator('#anContrib select[data-anc]').inputValue(),'acc');
    await p.goForward({waitUntil:'domcontentloaded'});await p.waitForFunction(()=>WRAP.dataset.tab==='cards');
    const forward=await locate();assert.equal(forward.back,cards.back,'Back and Forward never push duplicate entries');
    await go('analytics');await go('cards');
    await p.evaluate(()=>{showLogin('Сессия истекла. Войдите снова.');});
    await p.goBack({waitUntil:'domcontentloaded'});
    assert.equal(await p.locator('#login').isVisible(),true,'old report history cannot reopen the signed-out app');
    return {analytics,cards,back,forward};
   });
  }else{
   await scene('seller-browser-back',async()=>{
    await go('point');const point=await locate();
    await go('bonus');const bonus=await locate();
    await rotate(true);const landscape=await locate();
    await rotate(false);
    await p.goBack({waitUntil:'domcontentloaded'});await p.waitForFunction(()=>WRAP.dataset.tab==='point');const back=await locate();
    await p.goForward({waitUntil:'domcontentloaded'});await p.waitForFunction(()=>WRAP.dataset.tab==='bonus');const forward=await locate();
    return {point,bonus,landscape,back,forward};
   });
  }
  assert.deepEqual(error,[]);console.log(JSON.stringify({role,w,h,th,errors:error}));await cx.close();
 }
 }finally{await br.close();await new Promise(r=>srv.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
