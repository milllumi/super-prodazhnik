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
 for(const [width,scheme,preset,layout] of [[1440,'light','classic',false],[990,'dark','pixel',true],[1280,'light','style',true],[1024,'dark','comic',false],[320,'dark','comic',false],[390,'light','pixel',true]]){
  const c=await b.newContext({viewport:{width,height:860},colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block'});await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="seller"]').click();
  async function gate(){
   await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
   if(await p.locator('#newsGate').isVisible()){
    const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();
    await p.locator('#ngGo').click();
   }
  }
  await gate();
  await p.locator('#btnTheme').click();await p.locator('#themePanel [data-pre="'+preset+'"]').click();await p.locator('#themeLayout').setChecked(layout);await p.locator('#thX').click();
  const panel=p.locator('#attachSellerNav'), desk=width>=901;
  assert.equal(await panel.isVisible(),desk);
  assert.equal(await p.locator('#btnTasks').isVisible(),false);
  assert.equal(await p.locator('#mnav [data-mt=__tasks]').count(),0);
  assert.equal(await p.locator('[data-home-task-open]').count(),0);
  const routes={main:'#mainc',point:'#pointc',bonus:'#bonusc',attach:'#attc',vmr:'#vmrc',...(!desk?{rating:'.side'}:{})};
  const ensure=async id=>{
   await p.waitForFunction(id=>document.querySelector('#wrap').dataset.tab===id,id);
   for(const [route,sel] of Object.entries(routes))assert.equal(await p.locator('#content '+sel).isVisible(),route===id,route+' visible on '+id);
   if(desk){
    assert.equal(await panel.locator('[aria-current=page]').getAttribute('data-attach-nav'),id);
    assert.ok(await p.locator('#sellerRail #ratingCard').isVisible());
    assert.ok(await p.locator('#sellerRail .rr-winner').isVisible());
   }
  };
  if(desk){
   assert.equal(await panel.getByRole('link').count(),5);
   assert.equal(await panel.locator('[data-attach-nav=rating]').count(),0);
   assert.equal(await p.locator('#sellerRail').evaluate(n=>getComputedStyle(n).position),'sticky');
   await ensure('main');
   const left=await p.locator('#ratingCard').boundingBox(), main=await p.locator('#mainc').boundingBox();
   assert.ok(left.x+left.width<=main.x);
   const navBox=await panel.boundingBox();
   assert.ok(left.y>=navBox.y+navBox.height-1);
   assert.ok(await p.locator('#sellerRail #attachSellerNav').isVisible());
   assert.equal(await panel.evaluate(el=>getComputedStyle(el).position),'static');
   if(width===1440){
    const pinned=await p.evaluate(async()=>{
     scrollTo(0,350);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
     const top=document.querySelector('#sellerRail').getBoundingClientRect().top,y=scrollY,header=document.querySelector('#app .top').getBoundingClientRect().bottom;
     scrollTo(0,0);return {top,y,header};
    });
    assert.ok(pinned.y>100 && Math.abs(pinned.top-pinned.header)<2,JSON.stringify(pinned));
   }
   const portrait=await p.locator('#ratingCard .rr-portrait .rating-avatar').boundingBox();
   assert.ok(portrait.width>=80&&portrait.y+portrait.height<=860);
   assert.equal(await p.locator('#ratingCard .rr-leaders li').count(),5);
   assert.ok(await p.evaluate(()=>{const rail=document.querySelector('#sellerRail');return rail.scrollWidth<=rail.clientWidth+1;}));
   for(const route of ['point','bonus','attach','vmr']){
    await panel.locator('[data-attach-nav='+route+']').click();await ensure(route);
    assert.ok(p.url().endsWith('#section='+route));
    if(route==='vmr'){await p.locator('#vmrHistory').click();await p.getByRole('dialog',{name:'История ручных замеров'}).waitFor();await p.keyboard.press('Escape');}
   }
   await p.goBack();await ensure('attach');
   await p.goForward();await ensure('vmr');
   await p.reload({waitUntil:'domcontentloaded'});await gate();await ensure('vmr');
   if(await p.locator('#btnNews').isVisible())await p.locator('#btnNews').click();
   else {await p.locator('#vmrUtility summary').click();await p.locator('#vmrUtility [data-vmr-app-action=btnNews]').click();}
   await p.locator('#newsView').waitFor();
   assert.ok(await panel.isVisible());
   assert.equal(await p.locator('#ratingCard').isVisible(),false);
   await p.evaluate(()=>location.hash='section=rating');await ensure('main');
   if(width===1440){
    await p.locator('#ratingCard #rrType').selectOption('smart');
    await p.locator('#ratingCard #rrType').focus();
    await p.setViewportSize({width:390,height:860});
    await p.locator('#mnav [data-mt=rating][aria-current=page]').waitFor();
    assert.equal(await p.locator('#ratingCard [data-rt=smart]').getAttribute('aria-pressed'),'true');
    assert.ok(await p.evaluate(()=>document.activeElement?.matches('#ratingCard #rrType,#ratingCard [data-rt=smart]')),'focused nomination survives the breakpoint');
    assert.ok(await p.locator('#content #ratingCard').isVisible());
    assert.equal(await p.locator('#rrBasis').count(),0);
    await p.setViewportSize({width:1440,height:860});await ensure('main');
    assert.ok(await p.locator('#sellerRail #rrBasis').isVisible());
    assert.equal(await p.locator('#rrType').inputValue(),'smart');
    assert.ok(await p.locator('#rrType').evaluate(el=>el===document.activeElement));
    await p.evaluate(()=>{store.set(themeKey(),JSON.stringify({pre:'classic',scheme:'light',layout:true}));themeLoad();});
    await p.locator('#ratingCard .rr-guide summary').click();
    assert.ok(await p.locator('#ratingCard .rr-guide').evaluate(el=>el.open));
    await p.setViewportSize({width:390,height:860});
    await p.locator('#content #ratingCard .rr-guide').waitFor();
    assert.ok(await p.locator('#ratingCard .rr-guide').evaluate(el=>el.open));
    assert.ok(await p.locator('#ratingCard .rr-guide summary').evaluate(el=>el===document.activeElement));
    await p.setViewportSize({width:1440,height:860});await ensure('main');
    assert.ok(await p.locator('#ratingCard .rr-guide').evaluate(el=>el.open));
   }
  }else{
   const rating=p.locator('#mnav [data-mt=rating]');
   await rating.click();await ensure('rating');assert.equal(await rating.getAttribute('aria-current'),'page');
   await p.locator('#mnav [data-mt=__more]').click();await p.locator('#msheet [data-mt=vmr]').click();await ensure('vmr');
  }
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(error,[]);
  console.log('PASS',width,scheme,preset,layout?'renewed':'classic-layout');
  await c.close();
 }
 }finally{await b.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
