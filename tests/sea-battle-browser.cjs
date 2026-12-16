const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
(async()=>{
 const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'};
 const server=http.createServer(async(req,res)=>{try{
  const u=new URL(req.url,'http://127.0.0.1'),f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
  if(!f.startsWith(root+'/'))throw Error();
  res.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));
 }catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{}),args:['--no-sandbox']});
 try{
  for(const width of [320,390,768,1024,1440]){
   const c=await b.newContext({viewport:{width,height:900},hasTouch:width<=768,serviceWorkers:'block',reducedMotion:'reduce'});
   await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
   await c.addInitScript(()=>localStorage.setItem('ny','0'));
   const p=await c.newPage(),errors=[];p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
   await p.goto(origin+'/',{waitUntil:'domcontentloaded'});await p.locator('#btnIntranet').click();await p.locator('[data-demo="tm"]').click();
   await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
   if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
   const host=p.locator('#m-seabattle'),direction=k=>host.locator('[data-type="'+k+'"]'),control=k=>host.locator('[data-sb="'+k+'"]');
   for(const preset of ['classic','pixel','style','comic'])for(const mode of ['light','dark']){
    await p.locator('#btnTheme').click();
    const layout=p.locator('#themeLayout');if(!await layout.isChecked())await layout.check();
    await p.locator('#themePanel [data-pre="'+preset+'"]').click();
    await p.locator('#thSchemeSelect').selectOption(mode);
    await p.evaluate(()=>{const x=document.querySelector('#thX');if(x.getClientRects().length)x.click();});
    await p.waitForFunction(([s,m])=>document.documentElement.dataset.pre===s&&document.documentElement.dataset.theme===m,[preset,mode]);
    await p.evaluate(()=>setTab('seabattle'));await host.locator('[data-sb="list"] table').waitFor();
    await direction('smart').click();await control('reset').click();
    assert.equal(await control('list').locator('tbody tr').count(),2);
    await control('shop').selectOption('demo-north');assert.equal(await control('list').locator('tbody tr').count(),1);
    await direction('pack').click();await control('reset').click();assert.equal(await control('list').locator('tbody tr').count(),2);
    await control('person').selectOption('demo-c');assert.equal(await control('list').locator('tbody tr').count(),1);
    await direction('smart').click();assert.equal(await control('shop').inputValue(),'demo-north');
    await direction('pack').click();assert.equal(await control('person').inputValue(),'demo-c');
    await control('reset').click();await host.locator('[data-day="2026-12-09"]').click();assert.equal(await control('list').locator('tbody tr').count(),1);
    assert.equal(await host.locator('[data-day="2026-12-09"]').getAttribute('aria-pressed'),'true');
    assert.equal(await host.locator('.sb-direction .xt,.sb-filters .xt').count(),0,'navigation and filters must not receive nested export buttons');
    const geometry=await host.evaluate(el=>({page:document.documentElement.scrollWidth,viewport:innerWidth,controls:[...el.querySelectorAll('.sb-direction,.sb-filters select,.sb-filters button')].map(n=>{const r=n.getBoundingClientRect();return {tag:n.tagName,cls:n.className,key:n.dataset.sb||n.dataset.type,minHeight:getComputedStyle(n).minHeight,cssHeight:getComputedStyle(n).height,left:r.left,right:r.right,height:r.height}})}));
    assert(geometry.page<=geometry.viewport+1,JSON.stringify(geometry));
    assert(geometry.controls.every(x=>x.left>=-1&&x.right<=geometry.viewport+1&&x.height>=43),JSON.stringify(geometry));
    await p.evaluate(()=>setTab('results'));assert.equal(await host.locator('.sea-battle').count(),0);
    console.log('PASS',width,preset,mode);
   }
   // Exercise real report lifecycle on both mobile and desktop; no real accounts or data.
   if(width===390||width===1440){
    await p.evaluate(async()=>{
     window.__sbBaseApi=api;
     window.__sbFixture=await api({action:'sea_battle',token:store.get('token')});
     window.__sbPending=[];
     api=(q,o)=>q.action==='sea_battle'?new Promise(resolve=>window.__sbPending.push(resolve)):window.__sbBaseApi(q,o);
     setTab('seabattle');
    });
    await p.waitForFunction(()=>window.__sbPending.length===1);
    assert.equal(await host.locator('.sea-battle').count(),0,'no old data during load');
    await p.evaluate(()=>{setTab('results');window.__sbPending.shift()(window.__sbFixture);});
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    assert.equal(await host.locator('.sea-battle').count(),0,'late response must not repopulate departed report');
    await p.evaluate(()=>{setTab('seabattle');});
    await p.waitForFunction(()=>window.__sbPending.length===1);
    await p.evaluate(()=>window.__sbPending.shift()({...window.__sbFixture,checks:[],latest:''}));
    await host.locator('.sea-battle').waitFor();
    assert.match(await control('list').innerText(),/Данные за период ещё не загружены/);
    assert.equal(await control('count').innerText(),'Нет данных');
    assert.deepEqual(await host.locator('.sb-kpi b').allTextContents(),['—','—','—']);
    await p.evaluate(()=>{void loadSeaBattle();});
    await p.waitForFunction(()=>window.__sbPending.length===1);
    await p.evaluate(()=>window.__sbPending.shift()({...window.__sbFixture,checks:[]}));
    await host.locator('.sea-battle').waitFor();
    assert.match(await control('list').innerText(),/Подходящих чеков нет/);
    assert.deepEqual(await host.locator('.sb-kpi b').allTextContents(),['0','0','0']);
    await p.evaluate(()=>{void loadSeaBattle();});
    await p.waitForFunction(()=>window.__sbPending.length===1);
    await p.evaluate(()=>window.__sbPending.shift()({...window.__sbFixture,checks:[...window.__sbFixture.checks,window.__sbFixture.checks[0]]}));
    await host.getByText('Не удалось проверить целостность данных Морского боя.').waitFor();
    assert.equal(await host.locator('.sea-battle').count(),0);
    await host.getByRole('button',{name:'Повторить',exact:true}).click();
    await p.waitForFunction(()=>window.__sbPending.length===1);
    await p.evaluate(()=>window.__sbPending.shift()(window.__sbFixture));
    await control('list').locator('table').waitFor();
    assert.equal(await control('list').locator('tbody tr').count(),2);
    await p.evaluate(()=>{api=window.__sbBaseApi;setTab('results');});
    console.log('PASS',width,'late response, missing vs zero, malformed response and retry');
   }
   assert.deepEqual(errors,[]);await c.close();
  }
 }finally{await b.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exit(1)});
