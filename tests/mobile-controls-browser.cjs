const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'};
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
  const pathname=new URL(req.url,'http://127.0.0.1').pathname;
  const f=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!f.startsWith(root+'/'))throw Error();
  res.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));
 }catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{}),args:['--no-sandbox']});
 try{
 for(const [width,theme,scheme] of [[320,'classic','dark'],[390,'pixel','light'],[390,'comic','dark'],[390,'style','light'],[1440,'classic','light']]){
  const touch=width<700, ctx=await browser.newContext({viewport:{width,height:820},hasTouch:touch,isMobile:touch,colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block'});
  await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await ctx.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await ctx.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="tm"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.evaluate(preset=>{store.set(themeKey(),JSON.stringify({pre:preset,scheme:'system',layout:false}));themeLoad();},theme);
  const more=p.locator('#mnav [data-mt="__more"]');
  const sheet=p.locator('#msheet');
  const open=async()=>{await more.tap();await p.locator('#msheet.open .ms-p').waitFor();};
  const go=async tab=>{
    if(touch){await open();await sheet.locator('[data-mt="'+tab+'"]').tap();}
    else await p.locator('#tabnav [data-tab="'+tab+'"]').click();
    await p.waitForFunction(t=>WRAP.dataset.tab===t,tab);
  };
  if(touch){
    await open();
    const groups=sheet.locator('.ms-b section'), first=groups.first();
    assert.equal(await first.locator('h3').textContent(),'Быстрые отчёты');
    const ids=await first.locator('[data-mt]').evaluateAll(nodes=>nodes.map(n=>n.dataset.mt));
    assert.deepEqual(ids,['analytics','cards','reports']);
    for(const id of ids)assert.equal(await sheet.locator('[data-mt="'+id+'"]').count(),1);
    const y=await first.boundingBox(), window=await sheet.locator('.ms-b').boundingBox();
    assert.ok(y.y>=window.y-1&&y.y+y.height<=window.y+window.height);
    await first.locator('[data-mt=reports]').tap();
    await p.waitForFunction(()=>WRAP.dataset.tab==='reports');
    assert.equal(await more.getAttribute('aria-current'),'page');
    assert.equal(await sheet.isVisible(),false);
    assert.deepEqual(await p.locator('#mnav [data-mt]').evaluateAll(nodes=>nodes.map(n=>n.dataset.mt)),['results','dayres','vmr','attach','__more']);
  }else{
    assert.equal(await more.isVisible(),false);
    assert.equal(await p.locator('#tabnav [data-tab=reports]').count(),1);
  }
  await go('pivot');
  const table=p.locator('#pvTable table'), wrap=p.locator('#pvTable'), hint=p.locator('#pvScrollHint');
  await table.waitFor();
  if(touch){
    await hint.waitFor();assert.match(await hint.innerText(),/Листайте вправо/);
    const g=await wrap.evaluate(e=>{
      const cell=e.querySelector('tbody th');const before=cell.getBoundingClientRect();
      e.scrollLeft=150;const after=cell.getBoundingClientRect();
      return {delta:Math.abs(before.left-after.left),label:after.width,w:e.clientWidth,total:e.scrollWidth,left:e.scrollLeft};
    });
    assert.ok(g.total>g.w&&g.left>=100&&g.delta<=1&&g.label<g.w*0.55,JSON.stringify(g));
    await wrap.evaluate(e=>{e.scrollLeft=e.scrollWidth;});
    await p.waitForFunction(()=>document.querySelector('#pvScrollHint').textContent.includes('влево'));
    await p.locator('#pvFrom').fill('2080-01-01');await p.locator('#pvForm [type="submit"]').tap();
    await p.locator('#pvTable .pv-empty').waitFor();
    assert.equal(await hint.isVisible(),false);
    assert.equal(await wrap.getAttribute('tabindex'),null);
  }else{
    assert.equal(await hint.isVisible(),false);
    assert.equal(await table.locator('tbody th').first().evaluate(e=>getComputedStyle(e).position),'static');
  }
  await go('auth');
  const period=p.locator('#m-auth .tma-segment button'), rows=p.locator('#m-auth .tma-person');
  await rows.first().waitFor();
  const dimensions=await period.evaluateAll(x=>x.map(e=>e.getBoundingClientRect().height));
  const row=await rows.first().boundingBox();
  if(touch){assert.ok(dimensions.every(h=>h>=44));assert.ok(row.height>=44);await period.last().tap();assert.equal(await period.last().getAttribute('aria-pressed'),'true');}
  else {assert.ok(dimensions.every(h=>h<44));assert.ok(row.height<44);}
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(error,[]);
  console.log('PASS',width,theme,scheme,'menu access and order, pivot labels and hint, login history controls');
  await ctx.close();
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
