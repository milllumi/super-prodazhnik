const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
(async()=>{
  const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'};
  const server=http.createServer(async(req,res)=>{try{
    const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
    if(!f.startsWith(root+'/'))throw Error();
    res.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));
  }catch{res.statusCode=404;res.end();}});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
  const b=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM}:{}),args:['--no-sandbox']});
  try {
    for(const [width,preset,scheme,touch,reduce] of [[1440,'classic','light',false,false],[390,'pixel','dark',true,false],[1440,'style','dark',false,false],[320,'comic','light',true,false],[390,'style','light',true,true],[1440,'comic','dark',false,true]]){
      const c=await b.newContext({viewport:{width,height:820},hasTouch:touch,isMobile:touch,colorScheme:scheme,reducedMotion:reduce?'reduce':'no-preference',serviceWorkers:'block'});
      await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
      await c.addInitScript(()=>localStorage.setItem('ny','0'));
      const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
      await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
      await p.locator('#btnIntranet').click();await p.locator('[data-demo="tm"]').click();
      await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
      if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
      await p.evaluate(([pre,scheme])=>{store.set(themeKey(),JSON.stringify({pre,scheme,layout:true}));themeLoad();},[preset,scheme]);
      await p.evaluate(()=>{
        window.waitForFixture={}; const orig=api;
        api=(data,opt)=>window.holdActions?.has(data.action)?new Promise((resolve,reject)=>{
          (waitForFixture[data.action]||=[]).push((kind)=>kind==='error'?reject(Error('fixture network')):resolve(orig(data,opt)));
        }):orig(data,opt);
        window.holdActions=new Set(['cards_get','tm_report']);
        window.resume=(action,kind)=>waitForFixture[action]?.shift()?.(kind);
      });
      await p.locator('#siteBoot .sl-screen').waitFor({state:'hidden'});
      const visit=async(route)=>p.evaluate(k=>{scrollTo(0,0);setTab(k);},route);
      const cards=p.locator('#m-cards [data-sl-report="cards"]');
      const reportArt=cards.locator('.sl-surface');
      await visit('cards');await cards.waitFor();
      assert.equal(await reportArt.locator('.sl-mark use').getAttribute('href'),'#lg');
      assert.equal(await reportArt.locator('.sl-job').textContent(),'Карточки');
      assert.match(await reportArt.getAttribute('class'),new RegExp('sl-'+preset+'$'));
      assert.equal((await cards.getAttribute('class'))==='sl-dark',scheme==='dark');
      assert.equal(await reportArt.locator('.sl-route svg:visible').count(),0);
      const geometry=await reportArt.evaluate(e=>{const c=getComputedStyle(e),title=getComputedStyle(e.querySelector('.sl-job'));return [c.minBlockSize,c.borderRadius,title.fontSize]});
      const animations=await reportArt.evaluate(e=>e.getAnimations({subtree:true}).map(a=>a.animationName));
      if(reduce)assert.deepEqual(animations,[]);else{
        assert.ok(animations.includes(({classic:'sl4-classic-aurora',pixel:'sl4-material-swell',style:'sl4-style-scan',comic:'sl4-comic-paper'}[preset])));
        assert.equal(animations.some(n=>n.startsWith('sl4-report-')),false);
        await p.evaluate(()=>document.documentElement.setAttribute('data-sl-paused',''));
        assert.ok(await reportArt.evaluate(e=>e.getAnimations({subtree:true}).every(a=>a.playState==='paused')));
        await p.evaluate(()=>document.documentElement.removeAttribute('data-sl-paused'));
      }
      const art=await reportArt.evaluate(el=>{
        const stage=el.querySelector('.sl4-stage'),r=el.getBoundingClientRect(),s=stage.getBoundingClientRect();
        return [r.width-s.width,r.height-s.height,getComputedStyle(stage).pointerEvents,stage.getAttribute('aria-hidden')];
      });
      assert.ok(Math.abs(art[0])<3&&Math.abs(art[1])<3,'Backdrop stays within report pane');
      assert.deepEqual(art.slice(2),['none','true']);
      assert.equal(await p.locator('#siteBoot .sl-screen:visible').count(),0);
      assert.equal(await p.locator('#app').getAttribute('inert'),null);
      assert.equal(await p.locator('#btnTheme').isVisible(),true);
      assert.ok(['static','relative'].includes(await reportArt.evaluate(e=>getComputedStyle(e).position)));
      assert.equal(await reportArt.evaluate(e=>document.querySelector('#m-cards').contains(e)),true);
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      await p.waitForTimeout(70);
      assert.equal(await p.locator('.report-route-cue').count(),0);
      if(!reduce&&process.env.PREVIEW==='1')await p.screenshot({path:require('node:path').join(__dirname,'cards-'+preset+'.png')});
      await p.evaluate(()=>resume('cards_get'));
      await cards.waitFor({state:'detached'});
      const toggle=p.locator('#m-cards [data-cpg="emp"]');
      await toggle.focus();await p.keyboard.press('Space');
      assert.equal(await cards.count(),1,'Uncached employee tab is a real fetch and shows its own loader');
      assert.equal(await cards.getAttribute('data-sl-progress'),null);
      assert.deepEqual(await reportArt.evaluate(e=>{const c=getComputedStyle(e),title=getComputedStyle(e.querySelector('.sl-job'));return [c.minBlockSize,c.borderRadius,title.fontSize]}),geometry);
      assert.equal(await toggle.evaluate(e=>e===document.activeElement),true);
      await p.waitForFunction(()=>waitForFixture.cards_get?.length>0);
      await p.evaluate(()=>resume('cards_get','error'));
      await p.locator('#m-cards [data-scoped-report-feedback] button').getByText('Повторить').waitFor();
      await cards.waitFor({state:'detached'});
      await visit('forecast');
      assert.equal(await p.locator('#anRisk [data-sl-report]').count(),0,'Preloaded forecast is never blocked');
      await visit('dl');
      const dl=p.locator('#m-dl [data-sl-report="dl"]');await dl.waitFor();await visit('forecast');
      assert.equal(await dl.isVisible(),false,'Changing route hides pending pane immediately');
      await p.evaluate(()=>resume('tm_report'));
      await visit('analytics');
      await p.locator('#m-analytics [data-an-tab=pace]').click();
      assert.equal(await p.locator('#m-analytics .an4-headline').isVisible(),true,'Local analytics visible even if data is still loading in sibling panels');
      const staff=p.locator('#m-analytics [data-an-tab="staff"]');
      await staff.click();
      await p.locator('#anContrib table').waitFor();
      assert.equal(await p.locator('#anContrib [data-sl-report="analytics"]').count(),0,'DL snapshot is shared within the current session');
      assert.equal(await p.evaluate(()=>window.waitForFixture.tm_report?.length||0),0,'Opening Risks and Pace does not preload SIM');
      await p.locator('#m-analytics [data-an-tab="sim"]').click();
      await p.locator('#anSim [data-sl-report="analytics"]').waitFor();
      await p.evaluate(()=>resume('tm_report'));
      await p.locator('#anSim [data-sl-report="analytics"]').waitFor({state:'detached'});
      assert.deepEqual(error,[]);
      console.log('PASS',width,preset,scheme,reduce?'reduced':'motion','actual async pending→ready/error, stable focus, branded on uncached employee tab, no cached branch blocking');
      await c.close();
    }
  }finally{await b.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1);});
