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
  const raw=await p.evaluate(()=>JSON.stringify(DATA.pointRes));
  await p.locator('#btnTheme').click();await p.locator('#themePanel [data-pre="'+preset+'"]').click();await p.locator('#themeLayout').check();await p.locator('#thX').click();
  assert.equal(await p.locator('html').getAttribute('data-pre'),preset);
  const entry=p.locator(width>=1024?'#attachSellerNav [data-attach-nav=point]':'#mnav [data-mt=point]');
  await entry.click();assert.equal(await p.locator('#wrap').getAttribute('data-tab'),'point');
  await p.locator('#pointc .salon2').waitFor();
  assert.equal(await p.locator('#mainc').isVisible(),false);
  assert.match(await entry.innerText(),/Мой салон/);
  const panel=p.locator('#salon2-group-0');assert.ok(await panel.isVisible());
  assert.equal(await panel.locator('tbody th').first().textContent(),'Телефоны');
  assert.match(await panel.locator('tbody tr').first().textContent(),/110\s000\s₽/);
  assert.ok((await panel.locator('tbody th').allTextContents()).every(x=>!/(?:руб\.?|шт\.?|₽|%)(?: |$)/iu.test(x)));
  assert.equal(await p.evaluate(()=>JSON.stringify(DATA.pointRes)),raw);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
  const actionable=panel.locator('[data-focus-row]').first();await actionable.click();
  const focus=await p.evaluate(()=>document.activeElement?.closest('[data-salon2-key]')?.dataset.salon2Key);
  assert.equal(focus,await actionable.getAttribute('data-focus-row'));
  assert.equal(await panel.locator('.salon2-mobile').isVisible(),width<741);
  if(width<741)assert.ok(await panel.locator('details[open]').count());
  await p.locator('#salon2-tab-0').focus();await p.keyboard.press('ArrowRight');
  assert.equal(await p.locator('#salon2-tab-1').getAttribute('aria-selected'),'true');
  await p.keyboard.press('End');
  assert.equal(await p.locator('#salon2-tab-2').getAttribute('aria-selected'),'true');
  await p.locator('#btnTheme').click();await p.locator('#themeLayout').uncheck();await p.locator('#thX').click();
  assert.equal(await p.locator('#pointc .salon2').count(),0);
  assert.match(await p.locator('#pointc tbody th').first().textContent(),/Телефоны руб/i);
  assert.deepEqual(error,[]);assert.deepEqual(bad,[]);
  console.log('PASS',width,scheme,preset,'actual role, navigation, labels, units, report parity, keyboard, layout OFF');
  await c.close();
 }));
 }finally{await b.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
