const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+'/'))throw Error();
 res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const executablePath=process.env.CHROMIUM;
 const browser=await chromium.launch({...(executablePath?{executablePath}:{}),args:['--no-sandbox']});
 try{
  const c0=await browser.newContext({serviceWorkers:'block'});await c0.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  const demo=await c0.newPage();await demo.goto(origin);await demo.locator('#btnIntranet').click();await demo.locator('[data-demo="seller"]').click();
  await demo.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  const fixture=await demo.evaluate(()=>DATA);
  await c0.close();
  const options=[
    {pre:'classic',scheme:'light',viewport:{width:1440,height:850},expectedArt:'classic',motion:'no-preference',outcome:'success'},
    {pre:'pixel',scheme:'dark',viewport:{width:390,height:844},expectedArt:'pixel',motion:'no-preference',outcome:'auth',touch:true},
    {pre:'style',scheme:'light',viewport:{width:320,height:680},expectedArt:'style',motion:'reduce',outcome:'error',touch:true},
    {pre:'comic',scheme:'dark',viewport:{width:760,height:325},expectedArt:'comic',motion:'no-preference',outcome:'escape',touch:true},
    {pre:'pixel',scheme:'system',viewport:{width:1024,height:740},expectedArt:'pixel',motion:'reduce',outcome:'watchdog',system:'dark',legacy:true}
  ];
  for(const opt of options){
   const {pre,scheme,viewport,expectedArt,motion,outcome,touch=false,system='light',legacy=false}=opt;
   const c=await browser.newContext({viewport,hasTouch:touch,isMobile:touch,colorScheme:system,reducedMotion:motion,serviceWorkers:'block'});
   await c.addInitScript(({pre,scheme,legacy})=>{
    localStorage.setItem('login','тестовая запись');localStorage.setItem('token','fixture-token'); localStorage.setItem('ny','0');
    localStorage.setItem('theme:тестовая запись',JSON.stringify({pre:legacy?undefined:pre,scheme}));
    if(legacy)localStorage.setItem('ios16','px');
   },opt);
   const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
   let dataGate;const dataQueued=[];
   await c.route('**/*',async r=>{
    if(r.request().url().startsWith(origin+'/'))return r.continue();
    if(r.request().method()!=='POST')return r.abort();
    const raw=r.request().postDataJSON();let value={};
    if(raw.action==='data'){
      value=await new Promise(ok=>{dataGate=ok;dataQueued.push(ok);});
    }else if(raw.action==='news_list')value={items:[]};
    else if(raw.action==='vmr_manual_get')value={items:[]};
    else if(raw.action==='avatars_get')value={avatars:{}};
    return r.fulfill({json:value,headers:{'access-control-allow-origin':'*'}});
   });
   if(outcome==='watchdog')await p.clock.install();
   await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
   const loader=p.locator('#siteBoot .sl-screen'),rootLoader=p.locator('#siteBoot'), app=p.locator('#app');
   await loader.waitFor();
   assert.equal(await rootLoader.getAttribute('data-sl-preset'),pre);assert.equal(await rootLoader.getAttribute('data-sl-color'),scheme==='system'?system:scheme);
   assert.equal(await loader.locator('.sl-art:visible').count(),1);
   assert.equal(await loader.locator('.sl-job').textContent(),'SUPER PROдажник');
   assert.equal(await loader.locator('.sl-mark use[href="#lg"]').isVisible(),true);
   assert.equal(await app.getAttribute('inert'),'');assert.equal(await app.getAttribute('aria-busy'),'true');
   await p.waitForFunction(()=>document.querySelector('.sl-notification').textContent==='Загружаем данные');
   const dims=await loader.evaluate(e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height,innerWidth,innerHeight];});
   assert.deepEqual(dims.slice(0,4),[0,0,dims[4],dims[5]]);
   const cssAnimations=await loader.evaluate(e=>e.getAnimations({subtree:true}).map(a=>a.animationName).filter(n=>n?.startsWith('sl-')));
   if(motion==='reduce')assert.deepEqual(cssAnimations,[]);else assert.ok(cssAnimations.some(n=>n.includes({classic:'orbit',pixel:'tile',style:'scan',comic:'ink-rays'}[pre])));
   if(outcome==='escape'){await p.keyboard.press('Escape');await loader.waitFor({state:'hidden'});assert.equal(await app.getAttribute('inert'),null);}
   if(outcome==='watchdog'){
    await p.clock.fastForward(12020);await loader.waitFor({state:'hidden'});assert.equal(await app.getAttribute('inert'),null);
    assert.match(await p.locator('#loading').innerText(),/Сервер собирает данные/);
   }
   assert.equal(typeof dataGate,'function');dataGate(outcome==='auth'?{error:'auth'}:outcome==='error'?{error:'network'}:fixture);
   await loader.waitFor({state:'hidden'});assert.equal(await app.getAttribute('inert'),null);assert.equal(await app.getAttribute('aria-busy'),null);
   if(outcome==='auth'){await p.locator('#login').waitFor();assert.match(await p.locator('#loginErr').innerText(),/Сессия истекла/);}
   else if(outcome==='error'){await p.waitForFunction(()=>document.querySelector('#loading').textContent.includes('Не удалось загрузить данные'));}
   else{
    await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA);
    assert.equal(await p.locator('#loading').isVisible(),false);
    if(outcome==='success'){
     await p.locator('#btnRefresh').click();await p.waitForFunction(()=>document.querySelector('#btnRefresh').classList.contains('spin'));
     assert.equal(await loader.isVisible(),false);assert.equal(await app.getAttribute('inert'),null);
     await new Promise(r=>setTimeout(r,50));assert.ok(dataQueued.length>=2);dataGate(fixture);
     await p.waitForFunction(()=>!document.querySelector('#btnRefresh').classList.contains('spin'));
     await p.locator('#btnLogout').click();await p.locator('#login').waitFor();
     assert.equal(await loader.isVisible(),false);
     await p.locator('#btnIntranet').click();await p.locator('[data-demo="seller"]').click();
     await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
     await loader.waitFor({state:'hidden'});
     assert.equal(await loader.isVisible(),false);
    }
   }
   assert.deepEqual(error,[]);
   console.log('PASS',pre,scheme,motion,outcome,viewport.width+'×'+viewport.height);
   await c.close();
  }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
