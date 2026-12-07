const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'};
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
 if(!f.startsWith(root+'/'))throw Error();
 res.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const br=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{
 for(const [w,h,season,reduce] of [[320,568,true,false],[390,768,false,false],[390,768,true,true],[1440,900,true,false]]){
  const c=await br.newContext({viewport:{width:w,height:h},isMobile:w<600,hasTouch:w<600,deviceScaleFactor:1,colorScheme:w===320?'light':'dark',reducedMotion:reduce?'reduce':'no-preference',serviceWorkers:'block'});
  await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(season=>{localStorage.setItem('ny',season?'1':'0');},season);
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  // Force the season independently of the tester's current local month.
  await p.clock.setFixedTime(new Date('2026-12-07T19:00:00Z'));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#loginForm').waitFor();
  await p.waitForFunction(s=>document.documentElement.hasAttribute('data-ny')===s,season);
  assert.equal(await p.locator('#nyIntro').count(),0,'ordinary startup must not cover the login form');
  assert.equal(await p.locator('#nyCv').count(),0,'login must not schedule per-frame canvas redraws');
  assert.equal(await p.locator('#login .lg-snow').isVisible(),season,'seasonal snowfall is retained');
  const metrics=await p.evaluate(()=>{
   const card=document.querySelector('#login .login-card'),cs=getComputedStyle(card);
   const rules=[...document.querySelector('#login').getAnimations({subtree:true})].map(a=>({
     name:a.animationName,keys:[...new Set(a.effect.getKeyframes().flatMap(k=>Object.keys(k).filter(x=>!['offset','computedOffset','easing','composite'].includes(x))))]
   }));
   return {rules,blur:cs.backdropFilter||cs.webkitBackdropFilter,overflow:document.documentElement.scrollWidth>innerWidth+1};
  });
  assert.equal(metrics.overflow,false);
  assert.equal(metrics.blur,'none');
  if(reduce)assert.equal(metrics.rules.length,0);
  else{
   assert.ok(metrics.rules.length&&metrics.rules.length<=4,JSON.stringify(metrics.rules));
   assert.ok(metrics.rules.every(r=>r.keys.every(k=>k==='transform'||k==='opacity')),JSON.stringify(metrics.rules));
  }
  if(process.env.LOGIN_SHOTS)await p.screenshot({path:path.join(process.env.LOGIN_SHOTS,`motion-${w}-${season}-${reduce}.png`),animations:'disabled'});
  // Enter the demo; holiday decorations in the app must still be independent.
  if(season){
   await p.locator('#btnIntranet').click();await p.locator('[data-demo="seller"]').click();
   await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&document.querySelector('#app:not([hidden])'));
   await p.waitForFunction(()=>document.querySelector('body > #nyCv'));
   assert.equal(await p.locator('#login').isVisible(),false);
   assert.equal(await p.locator('#login .lg-blobs').isVisible(),false);
  }
  assert.deepEqual(error,[]);
  console.log('PASS',w,season?'winter':'standard',reduce?'reduced motion':'normal motion','form, compositor-only styles, winter transition to app');
  await c.close();
 }
 }finally{await br.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
