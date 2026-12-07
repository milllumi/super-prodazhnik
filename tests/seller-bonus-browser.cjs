const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=process.argv[2]?path.resolve(process.argv[2]):path.resolve(__dirname,'..');
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+'/'))throw Error();
 res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {}),args:['--no-sandbox']});
 try{
 await Promise.all([[320,'dark','classic'],[390,'light','pixel'],[1440,'dark','style'],[1440,'light','comic']].map(async([width,scheme,preset])=>{
  const c=await b.newContext({viewport:{width,height:900},colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block'});await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),error=[],bad=[]; p.on('pageerror',e=>error.push(e.message));p.on('response',x=>{if(x.url().startsWith(origin)&&x.status()>=400)bad.push(x.url());});
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="seller"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  const raw=await p.evaluate(()=>JSON.stringify(DATA.bonus));
  const reference=await p.evaluate(()=>[fmt(DATA.bonus.total),fmt(DATA.bonus.shifts),fmt(DATA.bonus.avgDaily)]);
  await p.locator('#btnTheme').click();await p.locator('#themePanel [data-pre="'+preset+'"]').click();await p.locator('#themeLayout').check();await p.locator('#thX').click();
  const entry=p.locator(width>=1024?'#attachSellerNav [data-attach-nav=bonus]':'#mnav [data-mt=bonus]');
  await entry.click();assert.equal(await p.locator('#wrap').getAttribute('data-tab'),'bonus');
  await p.locator('#bonusc .sellerBonus').waitFor();
  assert.equal(await p.locator('#mainc').isVisible(),false);
  assert.match(await entry.innerText(),/Мой бонус/);
  const el=p.locator('#bonusc .sellerBonus');
  const getStats=()=>Promise.all(['#sb-monthly-total','#sb-shifts','#sb-avg'].map(k=>p.locator(k).textContent()));
  assert.deepEqual(await getStats(),reference);
  assert.equal(await p.evaluate(()=>JSON.stringify(DATA.bonus)),raw);
  assert.ok(!(await el.textContent()).includes('₽'));
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1));
  assert.equal(await p.locator('#sb-groups').isVisible(),true);
  if(width<681)assert.equal(await p.locator('#sb-days').isVisible(),false);
  await p.locator('#sb-jump-days').click();
  assert.equal(await p.locator('#sb-days').isVisible(),true);
  const zero=p.locator('#sb-chart-days [aria-label="3 ноября: 0"]');
  await zero.click();
  await p.waitForFunction(()=>document.querySelector('#tip.on b')?.textContent==='3 ноября');
  assert.match(await p.locator('#tip').innerText(),/Бонус: 0/);
  await zero.focus();await p.keyboard.press('ArrowRight');
  assert.equal(await zero.getAttribute('aria-pressed'),'true');
  await p.keyboard.press('Enter');
  await p.waitForFunction(()=>document.querySelector('#tip.on b')?.textContent==='4 ноября');
  assert.match(await p.locator('#tip').innerText(),/Бонус: 2\s750/);
  await p.locator('#sb-nonzero').check();
  assert.equal(await zero.count(),0);assert.deepEqual(await getStats(),reference);
  await p.locator('#sb-mode-list').click();
  assert.equal(await p.locator('#sb-list tbody tr').count(),8);
  assert.ok(!(await p.locator('#sb-list').innerText()).includes('₽'));
  await p.locator('#btnTheme').click();await p.locator('#themeLayout').uncheck();await p.locator('#thX').click();
  assert.equal(await p.locator('#bonusc .sellerBonus').count(),0);
  assert.match(await p.locator('#bonusc').textContent(),/₽/);
  assert.match(await p.locator('#bonusc').textContent(),/Бонус по группам товаров/);
  assert.deepEqual(error,[]);assert.deepEqual(bad,[]);
  console.log('PASS',width,scheme,preset,'seller report parity, no currency, chart/date keyboard, zero filter, layout OFF');
  await c.close();
 }));
 }finally{await b.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
