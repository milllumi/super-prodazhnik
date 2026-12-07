const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+'/'))throw Error();
 res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {}),args:['--no-sandbox']});
 try{
 for(const [width,scheme,preset,renewed,touch] of [[1440,'light','classic',false],[924,'dark','pixel',true],[1024,'dark','style',false],[1366,'light','comic',true],[1024,'dark','classic',true,true]]){
  const c=await b.newContext({viewport:{width,height:width===924?550:860},hasTouch:!!touch,colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block'});
  await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>{localStorage.setItem('ny','0');localStorage.setItem('menuPref:guest',JSON.stringify({collapsed:true,x:10,y:780,order:['links']}));});
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  assert.equal(await p.locator('#btnDemoBack').count(),1);
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="tm"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){
   const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();
   await p.locator('#ngGo').click();
  }
  await p.evaluate(()=>store.set('menuPref:'+(store.get('login')||'guest'),JSON.stringify({collapsed:true,x:10,y:780,order:['links']})));
  await p.locator('#btnTheme').click();await p.locator('#themePanel [data-pre="'+preset+'"]').click();await p.locator('#themeLayout').setChecked(renewed);await p.locator('#thX').click();
  const header=p.locator('#app .top'),nav=p.locator('#app .seller-workspace #tabnav');
  assert.equal(await nav.isVisible(),true);
  assert.equal(await p.locator('#cpNavPrev,#cpNavNext,#mcol,#mfab').count(),0);
  assert.equal(await nav.evaluate(x=>getComputedStyle(x).position),'sticky');
  assert.equal(await nav.evaluate(x=>getComputedStyle(x).backgroundColor),await header.evaluate(x=>getComputedStyle(x).backgroundColor));
  assert.equal(await nav.evaluate(x=>getComputedStyle(x).boxShadow),'none');
  assert.equal(await p.locator('body').evaluate(e=>e.classList.contains('menu-dock')),false);
  assert.equal(await p.locator('#attachSellerNav').isVisible(),false);
  assert.equal(await p.locator('#mnav').isVisible(),false);
  assert.ok(await nav.locator('.rail-row').count()>=10);
  assert.ok(await nav.locator('.rail-group h2').count()>=3);
  assert.ok((await nav.locator('.rail-row svg').count()) >= 10);
  const checkGeometry=async()=>{
   const bb=await nav.boundingBox(),main=await p.locator('#workMain').boundingBox();
   assert.ok(bb.x + bb.width <= main.x);
   const all=await nav.locator('.rail-row').evaluateAll(nodes=>nodes.map(el=>{const r=el.getBoundingClientRect();return [r.left,r.right,r.height]}));
   assert.ok(all.every(([l,r,h])=>l>=bb.x&&r<=bb.x+bb.width+1&&h>=38));
   assert.ok(await nav.evaluate(e=>e.scrollWidth<=e.clientWidth));
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  };
  await checkGeometry();
  if(width===924){
   assert.ok(await nav.evaluate(n=>n.scrollHeight>n.clientHeight));
   const last=nav.locator('.rail-row').last();
   await last.focus();
   await p.waitForFunction(()=>document.querySelector('#tabnav').scrollTop>0);
   await p.keyboard.press('Enter');
   await p.waitForFunction(()=>scrollY===0);
   assert.ok(await nav.evaluate(n=>n.scrollTop>0));
   await p.evaluate(()=>setTab('results'));
   await p.waitForFunction(()=>document.querySelector('#tabnav').scrollTop<90);
   assert.ok(await p.evaluate(()=>Math.abs(window.scrollY)<=2));
  }
  await p.locator('#deskSkip').focus();await p.keyboard.press('Enter');
  assert.equal(await p.evaluate(()=>document.activeElement?.id),'workMain');
  for(const key of ['days','analytics','vmr','dayres','results']){
   const tab=nav.locator('.rail-row[data-tab="'+key+'"]');
   await tab.click();await p.waitForFunction(k=>WRAP.dataset.tab===k,key);
   assert.equal(await tab.getAttribute('aria-current'),'page');
   await checkGeometry();
   if(key==='vmr'&&renewed)assert.ok(await nav.locator('#vmrDeskTasks').isVisible());
  }
  const sticky=await p.evaluate(async()=>{
   scrollTo(0,360);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   return {pageY:scrollY,headerY:document.querySelector('#app .top').getBoundingClientRect().top,headerBottom:document.querySelector('#app .top').getBoundingClientRect().bottom,railY:document.querySelector('#tabnav').getBoundingClientRect().top};
  });
  assert.ok(sticky.pageY>0 && Math.abs(sticky.headerY)<2 && Math.abs(sticky.headerBottom-sticky.railY)<2,JSON.stringify(sticky));
  assert.deepEqual(error,[]);
  console.log('PASS',width,scheme,preset,'shared shell, left sidebar, permanent sections, no unwanted controls');
  await c.close();
 }
 }finally{await b.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
