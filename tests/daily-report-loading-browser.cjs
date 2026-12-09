const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
(async()=>{
 const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'};
 const server=http.createServer(async(req,res)=>{
  try{
   const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
   if(!f.startsWith(root+'/'))throw Error();
   res.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));
  }catch{res.statusCode=404;res.end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const executablePath=process.env.CHROMIUM,browser=await chromium.launch({...(executablePath?{executablePath}:{}),args:['--no-sandbox']});
 try{
 for(const [pre,scheme,width,motion] of [['classic','light',1440,'no-preference'],['pixel','light',320,'no-preference'],['style','dark',1440,'no-preference'],['comic','dark',390,'reduce']]){
  const c=await browser.newContext({viewport:{width,height:820},colorScheme:scheme,reducedMotion:motion,serviceWorkers:'block'});
  await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),errors=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>errors.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="tm"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.evaluate(([pre,scheme])=>{store.set(themeKey(),JSON.stringify({pre,scheme,layout:true}));themeLoad();},[pre,scheme]);
  await p.locator('#siteBoot .sl-screen').waitFor({state:'hidden'});
  await p.evaluate(()=>{
   const original=api;window.dayRequests=[];window.cardRequests=[];
   api=(q,o)=>['daily_sheet_plan','cards_get'].includes(q.action)?new Promise((resolve,reject)=>{
    (q.action==='daily_sheet_plan'?dayRequests:cardRequests).push({q,finish:kind=>kind==='reject'?reject(new Error('synthetic offline')):resolve(kind==='auth'?{error:'auth'}:kind==='error'?{error:'offline'}:original(q,o))});
   }):original(q,o);
  });
  if(process.env.DAY_SCREENSHOT_DIR)await p.addStyleTag({content:'body.isdemo::after{display:none!important}.demo-banner{visibility:hidden!important}'});
  await p.evaluate(()=>setTab('cards'));
  const ref=p.locator('#m-cards [data-sl-report="cards"] .sl-report:visible').first();
  await ref.waitFor();
  const referenceClass=await ref.getAttribute('class');
  const referenceStyle=await ref.evaluate(el=>[getComputedStyle(el).minHeight,getComputedStyle(el).borderRadius]);
  if(process.env.DAY_SCREENSHOT_DIR&&pre==='style')await p.screenshot({path:path.join(process.env.DAY_SCREENSHOT_DIR,'Загрузка-Карточек-для-сравнения.png')});
  await p.evaluate(()=>{for(const r of cardRequests)r.finish('error')});
  const dir=p.locator('#m-dayres'), cover=dir.locator('[data-dy-report] [data-sl-report] .sl-report:visible'), ready=()=>dir.locator('[data-day-copy]:enabled').waitFor();
  if(width<600)await p.locator('#mnav [data-mt="dayres"]').click();else await p.locator('#tabseg [data-tab="dayres"]').click();
  await cover.waitFor();
  assert.equal(await cover.locator('.sl-job').textContent(),'Итоги дня');
  assert.equal(await cover.locator('.sl-status').textContent(),'Собираем данные за день');
  assert.equal(await cover.locator('.sl-mark use').getAttribute('href'),'#lg');
  assert.equal(await cover.getAttribute('class'),referenceClass,'same report art as Cards');
  assert.deepEqual(await cover.evaluate(el=>[getComputedStyle(el).minHeight,getComputedStyle(el).borderRadius]),referenceStyle);
  assert.equal(await cover.evaluate(el=>{
   const r=el.getBoundingClientRect();return r.y>0&&r.height<innerHeight&&!!el.closest('#m-dayres [data-dy-report]')&&getComputedStyle(el).position!=='fixed';
  }),true,'loader is an in-flow report panel, not a viewport cover');
  assert.equal(await cover.evaluate(e=>e.parentElement.classList.contains('sl-dark')),scheme==='dark');
  assert.equal(await p.locator('#siteBoot .sl-screen:visible').count(),0);
  assert.equal(await p.locator('#app').getAttribute('inert'),null);
  assert.equal(await dir.getByRole('button',{name:'План на день',exact:true}).isEnabled(),true);
  const animated=await cover.evaluate(e=>e.getAnimations({subtree:true}).some(a=>a.effect.getTiming().iterations===Infinity));
  assert.equal(animated,motion!=='reduce','themed infinite animation respects reduced motion');
  assert.equal(await dir.locator('[data-day-matrix]').count(),0,'no half-loaded table');
  assert.equal(await dir.locator('[data-day-copy]').isDisabled(),true);
  assert.equal(await dir.locator('[data-dy-report]').getAttribute('aria-busy'),'true');
  if(process.env.DAY_SCREENSHOT_DIR&&(pre==='style'||pre==='pixel'))await p.screenshot({path:path.join(process.env.DAY_SCREENSHOT_DIR,`Загрузка-Итогов-дня-${width}.png`)});
  await p.evaluate(()=>dayRequests[0].finish('error'));
  await cover.waitFor({state:'hidden'});
  await dir.getByRole('button',{name:'Повторить загрузку плана'}).click();await cover.waitFor();
  await p.evaluate(()=>dayRequests[1].finish('ok'));
  await ready();await cover.waitFor({state:'hidden'});
  assert.equal(await dir.locator('[data-dy-report]').getAttribute('aria-busy'),null);
  await dir.getByRole('button',{name:'План на день',exact:true}).click();
  await ready();assert.equal(await cover.count(),0,'cached sibling tab does not flash a spinner');
  assert.equal(await p.evaluate(()=>dayRequests.length),2,'sharing and retry keep prior request behavior');
  await p.evaluate(()=>{DAY_SHEET_REQ.clear();dayComboDraw(DATA);});await cover.waitFor();
  assert.equal(await cover.locator('.sl-job').textContent(),'План на день');
  if(process.env.DAY_SCREENSHOT_DIR&&pre==='style')await p.screenshot({path:path.join(process.env.DAY_SCREENSHOT_DIR,'Загрузка-Плана-на-день.png')});
  await p.evaluate(()=>setTab('results'));
  await cover.waitFor({state:'hidden'});
  await p.evaluate(()=>dayRequests[2].finish('reject'));
  assert.equal(await cover.count(),0,'stale completion cannot reopen a cover');
  await p.evaluate(()=>{DAY_SHEET_REQ.clear();setTab('dayres');});await cover.waitFor();
  await p.evaluate(()=>dayRequests[3].finish('auth'));
  await cover.waitFor({state:'hidden'});
  await p.locator('#inLogin').waitFor();
  assert.deepEqual(errors,[]);
  console.log('PASS daily inline report loader',pre,scheme,width,'failure, retry, cached sibling, leaving, auth and motion');
  await c.close();
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1);});
