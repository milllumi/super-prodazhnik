const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'), output=path.join(root,'audit-transfer-visual');
const role=process.env.DESIGN_ROLE,scheme=process.env.DESIGN_SCHEME;
assert.ok(['seller','manager','tm'].includes(role));assert.ok(['light','dark'].includes(scheme));
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'};
(async()=>{
 await fs.mkdir(output,{recursive:true});
 const server=http.createServer(async(req,res)=>{try{
   const u=new URL(req.url,'http://127.0.0.1'),f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
   assert.ok(f.startsWith(root+'/'));res.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));
 }catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({args:['--no-sandbox']});
 let failures=0,opened=0;
 try{
 for(const [width,height] of [[320,900],[390,900],[568,320],[900,900],[1440,900]])for(const preset of ['classic','pixel','style','comic']){
  const name=[role,scheme,width,height,preset].join('-'),errors=[],touch=width<=900;
  const c=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block'});
  try{
   await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
   await c.addInitScript(()=>localStorage.setItem('ny','0'));
   const p=await c.newPage();p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));
   await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
   await p.locator('#login').waitFor();
   await p.screenshot({path:path.join(output,name+'-login.png')});
   await p.locator('#btnIntranet').click();await p.locator('[data-demo="'+role+'"]').click();
   await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
   if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
   await p.evaluate(({preset,scheme})=>{store.set(themeKey(),JSON.stringify({pre:preset,scheme,layout:true}));themeLoad();},{preset,scheme});
   assert.equal(await p.locator('html').getAttribute('data-pre'),preset);
   assert.equal(await p.locator('html').getAttribute('data-theme'),scheme);
   const routes=await p.evaluate(()=>tabsFor(ROLE,DATA).map(x=>x[0]).filter(id=>!(ROLE==='seller'&&sellerDesktop.matches&&id==='rating')));
   assert.ok(routes.length>=5,'role menu unexpectedly empty');
   for(const route of routes){
    try{
     if(await p.locator('#mnav').isVisible()){
      const primary=p.locator('#mnav [data-mt="'+route+'"]');
      if(await primary.isVisible())await primary.click();
      else{await p.locator('#mnav [data-mt="__more"]').click();await p.locator('#msheet [data-mt="'+route+'"]').click();}
     }else{
      const selector=role==='seller'?'#attachSellerNav [data-attach-nav="'+route+'"]':'#tabnav [data-tab="'+route+'"]';
      await p.locator(selector).click();
     }
     await p.waitForFunction(id=>WRAP.dataset.tab===id,route);
     await p.locator('#workMain').waitFor();
     await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
     await p.screenshot({path:path.join(output,name+'-'+route+'.png')});
     opened++;
     const geom=await p.evaluate(()=>({w:document.documentElement.scrollWidth,inner:innerWidth,main:document.querySelector('#workMain').getBoundingClientRect().width,active:[...document.querySelectorAll('#mnav [aria-current=page],#tabnav [aria-current=page],#attachSellerNav [aria-current=page]')].filter(el=>el.getClientRects().length).length}));
     assert.ok(geom.w<=geom.inner+1&&geom.main>0&&geom.active>=1,JSON.stringify(geom));
    }catch(e){failures++;console.error('FAIL route',name,route,e.message);}
   }
   assert.deepEqual(errors,[],'uncaught browser errors');
   console.log('CASE',name,'routes',routes.length);
  }catch(e){failures++;console.error('FAIL session',name,e.message);}
  finally{await c.close();}
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
 console.log('VISUAL opened='+opened+' failures='+failures);
 await fs.writeFile(path.join(output,'summary.json'),JSON.stringify({role,scheme,opened,failures},null,2));
 assert.equal(failures,0);
})().catch(err=>{console.error(err);process.exit(1)});
