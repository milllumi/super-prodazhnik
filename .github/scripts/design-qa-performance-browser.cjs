'use strict';
const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises'),cp=require('node:child_process');
const {chromium}=require('playwright'),{sample,metricDelta}=require('./design-qa-performance.cjs');
const root=path.resolve(__dirname,'../..');
const sizes=[[320,900],[390,900],[568,320],[900,900],[1440,900]],presets=['classic','pixel','style','comic'];
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
async function run(role,scheme){
 assert.ok(['seller','manager','tm'].includes(role)&&['light','dark'].includes(scheme));
 const git=(...args)=>cp.execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
 assert.equal(git('status','--porcelain','--untracked-files=no'),'','performance source must be clean');
 const source=git('rev-parse','HEAD'),out=path.join(root,'audit-transfer-results'),file=path.join(out,'performance-'+role+'-'+scheme+'.json');
 await fs.mkdir(out,{recursive:true});
 const manifest={schema:1,source,role,scheme,scope:'demo data, offline loopback, normal motion, headless callback cadence (not displayed FPS)',expectedSessions:20,environment:null,complete:false,sessions:[]};
 const save=async()=>{await fs.writeFile(file+'.tmp',JSON.stringify(manifest,null,2));await fs.rename(file+'.tmp',file);};
 await save();
 const server=http.createServer(async(req,res)=>{try{
  const u=new URL(req.url,'http://127.0.0.1'),f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
  if(!f.startsWith(root+'/'))throw Error('invalid path');res.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));
 }catch{res.statusCode=404;res.end();}});
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 const origin='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
  browser=await chromium.launch({...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{}),args:['--no-sandbox']});
  manifest.environment={browser:browser.version(),playwright:require('playwright/package.json').version,node:process.version,platform:process.platform,arch:process.arch,headless:true};await save();
  for(const [width,height] of sizes)for(const preset of presets){
   const row={width,height,preset,scheme,role,phases:[],routes:[],completed:[],errors:[],passed:false};manifest.sessions.push(row);await save();
   let c;
   try{
    const touch=width<=900;
    c=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,deviceScaleFactor:1,colorScheme:scheme,reducedMotion:'no-preference',serviceWorkers:'block'});
    await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());await c.addInitScript(()=>localStorage.setItem('ny','0'));
    const p=await c.newPage();p.setDefaultTimeout(7500);p.setDefaultNavigationTimeout(12000);p.on('pageerror',e=>row.errors.push(e.message));
    const cdp=await c.newCDPSession(p);await cdp.send('Performance.enable');const get=async()=>(await cdp.send('Performance.getMetrics')).metrics;
    const phase=async(name,action,ms)=>{
     const before=await get(),t=performance.now();await action();const actionMs=performance.now()-t;
     const frames=await sample(p,ms),after=await get();
     const state=await p.evaluate(()=>({visibility:document.visibilityState,reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches,visibleReportLoaders:[...document.querySelectorAll('[data-sl-report]')].filter(e=>e.getClientRects().length).length}));
     row.phases.push({name,actionMs,sample:frames,metrics:metricDelta(before,after),state});await save();
     assert.ok(frames.summary.usable&&state.visibility==='visible'&&!state.reducedMotion,'invalid performance sample '+name);
    };
    await phase('login-initial',async()=>{await p.goto(origin+'/',{waitUntil:'domcontentloaded'});await p.locator('#loginForm').waitFor({state:'visible'});},1200);
    row.navigation=await p.evaluate(()=>{const n=performance.getEntriesByType('navigation')[0];return n?{domContentLoaded:n.domContentLoadedEventEnd,load:n.loadEventEnd,responseEnd:n.responseEnd}:null;});
    await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(3000);
    await phase('login-steady',async()=>{},1200);
    await phase('demo-entry-including-news',async()=>{
     await p.locator('#btnIntranet').click();await p.locator('[data-demo="'+role+'"]').click();
     await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
     await p.locator('#siteBoot .sl-screen').waitFor({state:'hidden'});
     if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
     await p.locator('#workMain').waitFor({state:'visible'});
    },1000);
    await phase('theme-apply',async()=>{
     await p.evaluate(({preset,scheme})=>{store.set(themeKey(),JSON.stringify({pre:preset,scheme,layout:true}));themeLoad();},{preset,scheme});
     assert.equal(await p.locator('html').getAttribute('data-pre'),preset);assert.equal(await p.locator('html').getAttribute('data-theme'),scheme);
    },1000);
    row.routes=await p.evaluate(()=>tabsFor(ROLE,DATA).map(x=>x[0]).filter(id=>!(ROLE==='seller'&&sellerDesktop.matches&&id==='rating')));
    assert.ok(row.routes.length>=5&&new Set(row.routes).size===row.routes.length,'invalid route inventory');await save();
    for(const route of row.routes){
     await phase('route:'+route,async()=>{
      if(await p.locator('#mnav').isVisible()){
       const primary=p.locator('#mnav [data-mt="'+route+'"]');
       if(await primary.isVisible())await primary.click();else{await p.locator('#mnav [data-mt="__more"]').click();await p.locator('#msheet [data-mt="'+route+'"]').click();}
      }else{const selector=role==='seller'?'#attachSellerNav [data-attach-nav="'+route+'"]':'#tabnav [data-tab="'+route+'"]';await p.locator(selector).click();}
      await p.waitForFunction(id=>WRAP.dataset.tab===id,route);await p.locator('#workMain').waitFor({state:'visible'});
     },650);row.completed.push(route);await save();
    }
    await phase('workspace-idle',async()=>{},1200);
    assert.deepEqual(row.errors,[],'uncaught browser errors');assert.deepEqual(row.completed,row.routes);row.passed=true;
    console.log('MEASURED',role,scheme,width,height,preset,row.phases.length,'phases; no device acceptance');
   }catch(e){row.errors.push(String(e.message||e));console.error('FAIL',role,scheme,width,height,preset,e.message);}
   finally{if(c)await c.close();await save();}
  }
  assert.equal(git('rev-parse','HEAD'),source,'source changed');assert.equal(git('status','--porcelain','--untracked-files=no'),'','tracked source changed');
  manifest.complete=manifest.sessions.length===20&&manifest.sessions.every(s=>s.passed);await save();assert.ok(manifest.complete,'incomplete performance evidence');
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
}
module.exports={run};
