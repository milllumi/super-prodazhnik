const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json','.woff2':'font/woff2'};
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
 if(!f.startsWith(root+'/'))throw Error();
 res.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const br=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{
 for(const [w,h,season,reduce] of [[320,568,true,false],[390,768,false,false],[390,768,true,true],[1024,650,false,true],[1440,900,true,false]]){
  const c=await br.newContext({viewport:{width:w,height:h},isMobile:w<600,hasTouch:w<600,deviceScaleFactor:1,colorScheme:w===320?'light':'dark',reducedMotion:reduce?'reduce':'no-preference',serviceWorkers:'block'});
  await c.route('**/*',r=>r.request().url().startsWith(origin+'/')&&!(process.env.FONT_OFFLINE&&r.request().resourceType()==='font')?r.continue():r.abort());
  await c.addInitScript(season=>{localStorage.setItem('ny',season?'1':'0');},season);
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  // Force the season independently of the tester's current local month.
  await p.clock.setFixedTime(new Date('2026-12-07T19:00:00Z'));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#loginForm').waitFor();
  await p.waitForFunction(s=>document.documentElement.hasAttribute('data-ny')===s,season);
  assert.equal(await p.locator('#btnPinHelp, #btnInstall, #installHint').count(),0);
  assert.equal(await p.locator('#login .lg-tag').textContent(),'Видеть результат. Знать следующий шаг.');
  assert.deepEqual(await p.locator('#login .entry-tag-part').evaluateAll(parts=>{
    const f=parts.map(el=>{const s=getComputedStyle(el);return [s.fontFamily,s.fontSize,s.fontWeight,s.lineHeight,s.letterSpacing];});
    return [f.length,JSON.stringify(f[0])===JSON.stringify(f[1]),parts.every(el=>el.offsetWidth<=el.parentElement.clientWidth)];
  }),[2,true,true],'both motto phrases must have the same type and fit on narrow viewports');
  assert.ok(!(await p.locator('#loginLead').isVisible()),'regular sign-in has no redundant heading');
  assert.equal(await p.locator('#login .entry-particles').count(),0);
  assert.equal(await p.locator('#login .entry-frame-trace').count(),1);
  await p.evaluate(()=>document.fonts.ready);
  const cdp=await c.newCDPSession(p);
  await cdp.send('DOM.enable');await cdp.send('CSS.enable');
  const doc=await cdp.send('DOM.getDocument');
  const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:doc.root.nodeId,selector:'#login .wm-h .wm'});
  const rendered=await cdp.send('CSS.getPlatformFontsForNode',{nodeId});
  if(process.env.FONT_OFFLINE){
   assert.ok(rendered.fonts.some(x=>!x.isCustomFont&&x.glyphCount>0),'system fallback remains readable');
   assert.ok(await p.locator('#btnLogin').isEnabled());
  }else{
   assert.ok(rendered.fonts.some(x=>x.isCustomFont&&x.familyName.includes("Unbounded")&&x.glyphCount>8),JSON.stringify(rendered.fonts));
  }

  assert.equal(await p.locator('#login .entry-lockup').evaluate(el=>(getComputedStyle(el).backgroundImage.match(/gradient\(/g)||[]).length),1,'badge has no crosshair overlay');
  assert.equal(await p.locator('#login .lg-chips').count(),0);
  const layout=await p.evaluate(()=>{
   const brand=document.querySelector('#login .entry-brand');
   const access=document.querySelector('#login .entry-access');
   const card=document.querySelector('#loginForm').getBoundingClientRect();
   const title=document.querySelector('#login .wm').getBoundingClientRect();
   const field=document.querySelector('#inLogin').getBoundingClientRect();
   return {type:getComputedStyle(brand).display, cardWidth:card.width, titleRight:title.right, fieldLeft:field.left};
  });
  assert.equal(layout.type,w>=960?'flex':'contents');
  if(w>=960){assert.ok(layout.cardWidth>=820);assert.ok(layout.titleRight<layout.fieldLeft);}
  const metrics=await p.evaluate(()=>{
   const card=document.querySelector('#login .login-card'),cs=getComputedStyle(card);
   const rules=[...document.querySelector('#login').getAnimations({subtree:true})].map(a=>({
     name:a.animationName,keys:[...new Set(a.effect.getKeyframes().flatMap(k=>Object.keys(k).filter(x=>!['offset','computedOffset','easing','composite'].includes(x))))]
   }));
   return {rules,blur:cs.backdropFilter||cs.webkitBackdropFilter,overflow:document.documentElement.scrollWidth>innerWidth+1};
  });
  await p.evaluate(()=>{
   const style=()=>[...document.querySelectorAll('#login,.login-card,.login-card h1,.login-card .field,#btnLogin')].map(e=>{
     const x=getComputedStyle(e);return [x.backgroundImage,x.backgroundColor,x.color,x.fontFamily,x.borderRadius,x.boxShadow];
   });
   const first=JSON.stringify(style());
   const key=themeKey(), prior=store.get(key);
   for(const pre of ['classic','pixel','style','comic']){
     store.set(key,JSON.stringify({pre,scheme:'light',layout:true}));themeLoad();
     if(!document.documentElement.hasAttribute('data-entry')||document.documentElement.dataset.ios||document.getElementById('themeCss')||JSON.stringify(style())!==first)
       throw Error('Login leaked the '+pre+' theme');
   }
   if(prior===null)store.del(key);else store.set(key,prior);
  });
  assert.equal(metrics.overflow,false);
  assert.equal(metrics.blur,'none');
  if(w<=640)assert.ok(!metrics.rules.some(r=>r.name==='lgMotionSnow'),'mobile uses static winter snow');
  if(reduce)assert.equal(metrics.rules.length,0,JSON.stringify(metrics.rules));
  else{
   assert.ok(metrics.rules.length&&metrics.rules.length<=18,JSON.stringify(metrics.rules));
   assert.ok([(w>=960?'entryDesktopDivider':'entryTraceDown'),(w>=960?'entryDesktopSubmit':'entryTraceUp'),'entryAssemble','entryLock','entryCheckpoint','entryLatch','entryLevitate','entryWordmarkLift','entryProGlow'].every(n=>metrics.rules.some(r=>r.name===n)),JSON.stringify(metrics.rules));
   assert.ok(metrics.rules.every(r=>r.keys.every(k=>k==='transform'||k==='opacity')),JSON.stringify(metrics.rules));
  }
  if(w>=960){
   assert.ok(!metrics.rules.some(r=>r.name==='lgMotionEnter'||r.name==='entryTraceDown'||r.name==='entryTraceUp'),'desktop keeps form still');
  }else{
   assert.ok(!metrics.rules.some(r=>r.name==='entryDesktopDivider'||r.name==='entryDesktopSubmit'),'desktop effects are absent on mobile');
  }
  if(!reduce){
   const stable=await p.evaluate(async()=>{
    const badge=document.querySelector('#login .entry-lockup');
    const name=document.querySelector('#inLogin');
    const motion=badge.getAnimations().find(a=>a.animationName==='entryLevitate');
    if(!motion)return false;
    const timing=motion.effect.getTiming();
    if(timing.delay<2800||timing.iterations!==Infinity)return false;
    const expected=[...motion.effect.getKeyframes()].some(f=>f.transform.includes('-8px'));
    motion.pause();await motion.ready;
    motion.currentTime=timing.delay;
    const from=badge.getBoundingClientRect().top, inputTop=name.getBoundingClientRect().top;
    motion.currentTime=timing.delay+timing.duration/2;
    const moves=from-badge.getBoundingClientRect().top>=7.5;
    const inputSteady=name.getBoundingClientRect().top===inputTop;
    motion.currentTime=0;motion.play();
    return expected&&moves&&inputSteady;
   });
   assert.equal(stable,true,'only the assembled logo floats; the input remains still');
  }
  if(!reduce){
   const loopState=()=>p.evaluate(()=>{
    const card=document.querySelector('#login');
    const badge=card.querySelector('.entry-lockup');
    const logo=badge.getAnimations().find(a=>a.animationName==='entryLevitate');
    const divider=card.getAnimations({subtree:true}).find(a=>a.animationName==='entryDesktopDivider');
    const action=card.getAnimations({subtree:true}).find(a=>a.animationName==='entryDesktopSubmit');
    return [getComputedStyle(badge).animationPlayState,
      divider?getComputedStyle(card.querySelector('.entry-brand'),'::after').animationPlayState:null,
      logo?.effect.getTiming().duration,
      divider?.effect.getTiming().duration??null,
      divider?.effect.getTiming().iterations===Infinity, action?.effect.getTiming().iterations??null];
   });
   const resting=await loopState();
   assert.deepEqual(resting,['running',w>=960?'running':null,4200,w>=960?10000:null,w>=960,w>=960?1:null]);
   await p.locator('#inPin').fill('1234');
   const paused=await loopState();
   assert.equal(paused[0],'paused');if(w>=960)assert.equal(paused[1],'paused');
   await p.waitForFunction(()=>!document.querySelector('#login').hasAttribute('data-entry-paused'));
   assert.deepEqual(await loopState(),resting);
   await p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));});
   assert.deepEqual((await loopState()).slice(0,2),paused.slice(0,2));
   await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));});
   assert.deepEqual(await loopState(),resting);
   await p.locator('#inPin').fill('');
  }
  if(process.env.LOGIN_SHOTS)await p.screenshot({path:path.join(process.env.LOGIN_SHOTS,`motion-${w}-${season}-${reduce}.png`),animations:'disabled'});
  if(w===390&&reduce){
   const centered=await p.locator('#loginForm').evaluate(el=>{
    const f=el.getBoundingClientRect();return Math.abs(f.top-(innerHeight-f.bottom));
   });
   assert.ok(centered<=10,'the sole sign-in card is centered when it fits');
   await p.setViewportSize({width:390,height:360});
   await p.locator('#inPin').focus();
   await p.locator('#btnLogin').scrollIntoViewIfNeeded();
   const short=await p.locator('#btnLogin').evaluate(el=>{
    const r=el.getBoundingClientRect();
    return {visible:r.top>=0&&r.bottom<=innerHeight+1,scrolled:scrollY>0};
   });
   assert.deepEqual(short,{visible:true,scrolled:true},'short or keyboard-sized windows can scroll to sign in');
   await p.setViewportSize({width:w,height:h});
   await p.evaluate(()=>scrollTo(0,0));
  }
  // Enter the demo; holiday decorations in the app must still be independent.
  if(season){
   await p.evaluate(()=>store.set('theme:иванов демо',JSON.stringify({pre:'comic',scheme:'dark',layout:true})));
   await p.locator('#btnIntranet').click();await p.locator('[data-demo="seller"]').click();
   await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&document.querySelector('#app:not([hidden])'));
   await p.waitForFunction(()=>document.querySelector('body > #nyCv'));
   assert.equal(await p.locator('#login').isVisible(),false);
   assert.equal(await p.locator('#login .lg-blobs').isVisible(),false);
   assert.equal(await p.locator('html').getAttribute('data-entry'),null);
   assert.equal(await p.locator('html').getAttribute('data-pre'),'comic');
   await p.evaluate(()=>showLogin());
   assert.equal(await p.locator('html').getAttribute('data-entry'),'');
   assert.equal(await p.locator('html').getAttribute('data-ios'),null);
   assert.equal(await p.evaluate(()=>JSON.parse(store.get('theme:иванов демо')).pre),'comic');
  }
  assert.deepEqual(error,[]);
  console.log('PASS',w,season?'winter':'standard',reduce?'reduced motion':'normal motion','form, compositor-only styles, winter transition to app');
  await c.close();
 }
 }finally{await br.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
