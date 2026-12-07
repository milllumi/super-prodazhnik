const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+'/'))throw Error();
 res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{
 for(const [width,role,pref] of [[1440,'tm','light'],[390,'tm','dark'],[320,'tm','light'],[1280,'manager','light']]){
  const c=await browser.newContext({viewport:{width,height:960},colorScheme:pref,reducedMotion:'reduce',serviceWorkers:'block'});
  await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  if(width===1440)await c.grantPermissions(['clipboard-write','clipboard-read']);
  await c.addInitScript(()=>{localStorage.setItem('ny','0');window.pngText=[];const fill=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(t,...a){pngText.push(String(t));return fill.call(this,t,...a);};});
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="'+role+'"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  const tab=async t=>{
   if(width>=901)await p.locator('#tabseg [data-tab="'+t+'"]').click();
   else if(await p.locator('#mnav [data-mt="'+t+'"]').isVisible())await p.locator('#mnav [data-mt="'+t+'"]').click();
   else {await p.locator('#mnav [data-mt="__more"]').click();await p.locator('#msheet [data-mt="'+t+'"]').click();}
  };
  await tab('results');
  if(role==='manager'){
   assert.equal(await p.locator('.tp-month').count(),0);
   await tab('days');assert.equal(await p.locator('.tp-days').count(),0);assert.ok(await p.locator('#m-days .dy-spark').isVisible());
   assert.deepEqual(error,[]);await c.close();console.log('PASS manager: legacy views');continue;
  }
  const month=p.locator('#m-results .tp-month');
  await month.waitFor();
  assert.ok(await month.locator('.tp-ring').isVisible());
  assert.equal(await month.locator('[data-tp-salon]').count(),await p.evaluate(()=>DATA.salons.length));
  assert.ok(await month.locator('[data-home-task-open=rev]').isVisible());
  await month.locator('.tp-month-data summary').first().click();assert.ok(await month.locator('.tp-month-data details[open] tbody').isVisible());
  await month.locator('.tp-month-data summary').first().click();
  await month.locator('[data-tp-metric]').last().click();assert.equal(await month.locator('[data-tp-metric][aria-pressed=true]').count(),1);
  if(width===1440)await p.screenshot({path:'/tmp/tm-period-live-month.png'});
  await month.locator('[data-tp-salon]').first().click();
  assert.equal(await p.evaluate(()=>SEL),'0');await month.locator('[data-tp-days-nav]').click();
  const day=p.locator('#m-days .tp-day-card');
  await day.waitFor();
  const rows=await p.locator('#m-days table tbody tr').count(), full=await day.locator('[data-tp-day]').count();
  assert.ok(full>=7);assert.ok(await day.locator('[data-chart-last]').isVisible());
  await day.locator('[data-tp-period="7"]').click();assert.equal(await day.locator('[data-tp-day]').count(),7);
  assert.equal(await p.locator('#m-days table tbody tr').count(),rows);
  const recent=await day.locator('[data-chart-last]').textContent();
  await day.locator('[data-tp-day]').first().click();
  const first=await day.locator('[data-tp-day-value]').textContent();
  await p.keyboard.press('ArrowRight');assert.notEqual(await day.locator('[data-tp-day-value]').textContent(),first);
  assert.equal(await day.locator('[data-chart-last]').textContent(),recent);
  await day.locator('[data-tp-period="0"]').click();assert.equal(await day.locator('[data-tp-day]').count(),full);
  await p.evaluate(()=>{DIRSEL='phones';document.querySelector('#m-days').innerHTML=daysPane(DATA,aggregate(DATA));bindDays();animate();});
  assert.match(await day.locator('h2').textContent(),/Продажи по дням/);
  assert.ok(await p.locator('#m-days table').isVisible());
  assert.ok(await day.locator('.chart-copy-btn').isVisible());
  await day.locator('.copy-card-action[data-x=img]').waitFor();
  if(width===1440){
   await p.screenshot({path:'/tmp/tm-period-live-days.png'});
   await day.locator('.chart-copy-btn').click();await p.getByText('Диаграмма скопирована',{exact:true}).waitFor();
   assert.ok(await p.evaluate(async()=>{const [item]=await navigator.clipboard.read();return (await item.getType('image/png')).size>1000;}));
   assert.ok(await p.evaluate(()=>pngText.some(s=>s.includes('План:')&&s.includes('Факт:'))));
  }
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'width '+width);
  assert.deepEqual(error,[]);
  console.log('PASS',width,'TM: salon, month/days, detail table, period, keyboard, copy, no overflow');
  await c.close();
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
