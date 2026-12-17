const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const photo='/9j/4AAQSkZJRgABAgAAAQABAAD//gAQTGF2YzYxLjE5LjEwMQD/2wBDAAgEBAQEBAUFBQUFBQYGBgYGBgYGBgYGBgYHBwcICAgHBwcGBgcHCAgICAkJCQgICAgJCQoKCgwMCwsODg4RERT/xABLAAEBAAAAAAAAAAAAAAAAAAAABwEBAAAAAAAAAAAAAAAAAAAABhABAAAAAAAAAAAAAAAAAAAAABEBAAAAAAAAAAAAAAAAAAAAAP/AABEIABAAEAMBIgACEQADEQD/2gAMAwEAAhEDEQA/AJmAVGz/2Q==';
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const until=async(label,ready)=>{const deadline=Date.now()+7500;while(!ready()){if(Date.now()>=deadline)throw Error(label+' did not arrive within 7500 ms');await new Promise(r=>setTimeout(r,15));}};
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+'/'))throw Error();
 res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const executablePath=process.env.CHROMIUM,browser=await chromium.launch({...(executablePath?{executablePath}:{}),args:['--no-sandbox']});
 try{
  const fixtures={};
  for(const role of ['seller','tm']){
   const c=await browser.newContext({serviceWorkers:'block'});await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
   const demo=await c.newPage();await demo.goto(origin);await demo.locator('#btnIntranet').click();await demo.locator('[data-demo="'+role+'"]').click();
   await demo.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);fixtures[role]=await demo.evaluate(()=>DATA);await c.close();
  }
  for(const [role,preset,scheme,w,h,name,display,outcome,avatar] of [
   ['seller','classic','light',1440,820,'Фамилия Илья','Илья','read','photo'],
   ['tm','pixel','dark',390,844,'Фамилия Анна','Анна','escape','none'],
   ['seller','style','dark',320,640,'Фамилия Оченьдлинноепроверочноеотображаемоеимя','Оченьдлинноепроверочноеотображаемоеимя','reduce','none'],
   ['tm','comic','light',640,320,'Фамилия Алексей','Алексей','read','photo'],
   ['tm','classic','light',1440,820,'Фамилия Запрещено','Запрещено','auth','photo'],
   ['seller','classic','light',390,820,'Фамилия Чужой','Чужой','switch','photo'],
   ['seller','classic','light',390,844,'Фамилия Вера','Вера','read','broken'],
   ['tm','pixel','light',390,844,'Фамилия Денис','Денис','read','late'],
  ]){
   const fixture={...fixtures[role],name};
   const c=await browser.newContext({viewport:{width:w,height:h},colorScheme:scheme,reducedMotion:outcome==='reduce'?'reduce':'no-preference',serviceWorkers:'block'});
   await c.addInitScript(({preset,scheme})=>{
    // Every API request in this fixture is intercepted. The isolated CI network
    // namespace can otherwise report offline and skip the avatar preload entirely.
    Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>true});
    localStorage.setItem('login','самозванец');localStorage.setItem('token','fixture-token');localStorage.setItem('ny','0');
    localStorage.setItem('theme:самозванец',JSON.stringify({pre:preset,scheme,layout:true}));
   },{preset,scheme});
   const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
   const pending=[],avatarRequests=[];
   await c.route('**/*',async r=>{
    if(r.request().url().startsWith(origin+'/'))return r.continue();
    if(r.request().method()!=='POST')return r.abort();
    const raw=r.request().postDataJSON();let value={};
    if(raw.action==='data')value=await new Promise(ok=>pending.push(ok));
    else if(raw.action==='avatar_self'){avatarRequests.push(raw); if(avatar==='late')await new Promise(r=>setTimeout(r,2300));value={ok:true,avatar:avatar==='photo'||avatar==='late'?photo:avatar==='broken'?'https://example.test/no.jpg':''};}
    else if(raw.action==='news_list')value={items:[]};
    else if(raw.action==='vmr_manual_get')value={items:[]};
    else if(raw.action==='avatars_get')value={avatars:{}};
    return r.fulfill({json:value,headers:{'access-control-allow-origin':'*'}});
   });
   await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
   const loader=p.locator('#siteBoot .sl-screen'), greeting=p.locator('.sl5-greeting-copy'), cover=loader.locator('.sl5-cover');
   await loader.waitFor();
   assert.equal(await greeting.count(),0,'No personal greeting before verification');
   assert.ok(!(await loader.textContent()).includes('самозванец'));
   await p.waitForFunction(()=>document.querySelector('#btnRefresh').classList.contains('spin'));
   await until('Initial data and avatar requests',()=>pending.length&&avatarRequests.length);
   assert.equal(avatarRequests[0].token,'fixture-token');
   assert.equal(await loader.locator('.sl5-avatar').count(),0,'No personal portrait before data verification');
   if(outcome==='reduce')assert.equal(await cover.isVisible(),false);
   else {
    await loader.locator('.sl5-cover svg use').waitFor();
    assert.equal(await cover.locator('use').getAttribute('href'),'#lg');
    assert.ok(await cover.evaluate(e=>{const x=e.getBoundingClientRect();return x.width===innerWidth&&x.height===innerHeight;}));
    await p.waitForFunction(()=>document.querySelector('.sl5-running')&&!document.querySelector('.sl5-entering'));
   }
   if(outcome==='switch'){
    await p.evaluate(()=>{localStorage.setItem('token','other-fixture-token');window.dispatchEvent(new StorageEvent('storage',{key:'token'}));});
    pending.shift()(fixture);
    await loader.waitFor({state:'hidden'});
    assert.equal(await greeting.count(),0);
    await p.waitForTimeout(100);
    assert.equal(await greeting.count(),0,'Stale response never exposes a name');
   }else if(outcome==='auth'){
    pending.shift()({error:'auth'});
    await p.locator('#login').waitFor();
    assert.equal(await greeting.count(),0);
    assert.equal(await loader.isVisible(),false);
   }else{
    pending.shift()(fixture);
    if(outcome!=='reduce')await p.locator('#siteBoot .sl5-exiting .sl5-cover').waitFor();
    await greeting.waitFor();
    assert.equal(await greeting.textContent(),'Привет, '+display+'👋');
    assert.equal(await p.locator('#siteBoot .sl-notification').textContent(),'Привет, '+display);
    assert.equal(await greeting.count(),1);
    const portrait=loader.locator('.sl5-avatar');
    assert.equal(await portrait.count(),avatar==='photo'?1:0,'Portrait is shown only when valid and ready');
    if(avatar==='photo')assert.equal(await portrait.evaluate(i=>i.naturalWidth===16&&i.alt===''),true);
    assert.equal(await p.locator('#app').getAttribute('inert'),'','Site is revealed after the greeting');
    assert.equal(await loader.locator('.sl5-white').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(255, 255, 255)');
    assert.equal(await greeting.locator('.sl5-wave').evaluate(e=>getComputedStyle(e).animationName),outcome==='reduce'?'none':'sl5-wave');
    assert.equal(await loader.getAttribute('aria-hidden'),'true','Visual + one live announcement, not duplicate text');
    assert.equal(await loader.locator('.sl-mark use').getAttribute('href'),'#lg');
    assert.deepEqual(await greeting.evaluate(e=>{const b=e.getBoundingClientRect();return [b.x>=0,b.right<=innerWidth,b.y>=0,b.bottom<=innerHeight];}),[true,true,true,true]);
    if(outcome==='reduce')assert.equal(await greeting.evaluate(e=>getComputedStyle(e).animationName),'none');
    if(outcome==='escape')await p.keyboard.press('Escape');
    await loader.waitFor({state:'hidden'});
    assert.equal(await greeting.count(),0,'Greeting removed, not hidden in the DOM');
    assert.equal(await loader.locator('.sl5-avatar').count(),0);
    assert.equal(await p.locator('#app').getAttribute('inert'),null,'App is interactive immediately after the final frame');
    const header=role==='tm'?'#mgrHead':'#mainc';
    assert.match(await p.locator(header+' h1').textContent(),role==='tm'?/Отчёты по салонам/:/Результаты/);
    assert.ok((await p.locator(header+' .eyebrow').first().textContent()).includes(fixture.month));
    assert.ok((await p.locator('#upd').textContent()).trim().length>0,'Updated/check timestamp preserved');
    if(role==='tm'&&fixture.salons.length>1)assert.equal(await p.locator('#mgrHead [data-sel=all]').count(),1,'Salon filter preserved');
    assert.equal(await p.getByText(/^Привет, /).count(),0);
    await p.evaluate(k=>setTab(k),role==='tm'?'forecast':'point');
    await p.evaluate(()=>{load(true,true);});
    await p.waitForFunction(()=>document.querySelector('#btnRefresh').classList.contains('spin')); await until('Refresh data request',()=>pending.length);
    assert.equal(await loader.isVisible(),false,'Report and refresh do not replay');
    pending.shift()(fixture);
    await p.waitForFunction(()=>!document.querySelector('#btnRefresh').classList.contains('spin'));
    assert.equal(await greeting.count(),0);
    assert.equal(await p.getByText(/^Привет, /).count(),0);
   }
   assert.deepEqual(error,[]);
   console.log('PASS',role,preset,scheme,w+'×'+h,outcome,avatar);
   await c.close();
  }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
