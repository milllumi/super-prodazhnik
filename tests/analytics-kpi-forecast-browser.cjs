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
 for(const [width,role,pref] of [[1440,'tm','light'],[390,'tm','dark'],[320,'manager','light']]){
  const c=await browser.newContext({viewport:{width,height:900},colorScheme:pref,reducedMotion:'reduce',serviceWorkers:'block'});
  await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="'+role+'"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.evaluate(()=>{
   DATA.analyticsForecast={period:'2026-12',asOf:'07.12.2026',fraction:.193,weights:[.027,.055,.084,.113,.14,.166,.193],
      shops:[{name:'КЗН Ильича 21/8 БЛН (Юдино)',plans:{phones:180000,acc:18184,sim:77},facts:{phones:23970,acc:0}},{name:'Тестовая точка',plans:{phones:100000},facts:{phones:5000}}]};
   setTab('analytics');
  });
  const w=p.locator('#m-analytics .an-kpi-card');
  if(role==='manager'){assert.equal(await w.count(),0);assert.deepEqual(error,[]);await c.close();continue;}
  await w.waitFor();assert.match(await w.innerText(),/декабрь 2026/i);assert.match(await w.innerText(),/07\.12\.2026/);
  const input=w.locator('[data-an-kpi-shop]');await input.selectOption('КЗН Ильича 21/8 БЛН (Юдино)');
  const cells=w.locator('tbody tr');
  assert.match(await cells.nth(0).innerText(),/23\s*970.*180\s*000.*124\s*197.*69,0%/s);
  assert.match(await cells.nth(1).innerText(),/0\s*₽.*0,0%/s);
  assert.match(await cells.nth(4).innerText(),/—.*77\s*шт.*—.*—/s);
  assert.equal(await input.evaluate(el=>document.activeElement===el),true);
  if(process.env.KPI_SHOTS&&width===1440)await w.screenshot({path:require('node:path').join(process.env.KPI_SHOTS,'Ильича-прогноз-декабрь.png')});
  await p.evaluate(()=>{DATA.analyticsForecast.shops.reverse();loadAnalytics()});
  assert.equal(await input.inputValue(),'КЗН Ильича 21/8 БЛН (Юдино)');
  await p.evaluate(()=>{DATA.analyticsForecast={period:'2026-12',shops:[],weights:[],fraction:null,issue:'source_period_mismatch'};loadAnalytics();});
  assert.match(await w.innerText(),/не относится к месяцу текущего KPI ОСС/);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(error,[]);
  console.log('PASS',width,'rolling KPI month, precise Ilyicha plan and cutoff, true zero/no sale, unchanged role guard');
  await c.close();
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
