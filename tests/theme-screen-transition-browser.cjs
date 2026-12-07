const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const output=process.env.WIPE_CAPTURE_DIR;
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png'};
(async()=>{
  const server=http.createServer(async(req,res)=>{
    const u=new URL(req.url,'http://127.0.0.1'),f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
    if(!f.startsWith(root+'/')){res.statusCode=404;res.end();return;}
    try {const contents=await fs.readFile(f);res.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');res.end(contents);}
    catch{res.statusCode=404;res.end();}
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const origin='http://127.0.0.1:'+server.address().port;
  const b=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {}),args:['--no-sandbox']});
  try {
    await Promise.all([
      {width:1440,role:'tm',routeId:'analytics',scheme:'light',mode:'normal',freeze:!!output},
      {width:390,role:'seller',routeId:'attach',scheme:'dark',mode:'normal'},
      {width:390,role:'manager',routeId:'vmr',scheme:'light',mode:'normal'},
      {width:320,role:'seller',routeId:'main',scheme:'dark',mode:'reduce'},
      {width:1440,role:'manager',routeId:'dayres',scheme:'dark',mode:'unsupported'},
      {width:390,role:'tm',routeId:'analytics',scheme:'light',mode:'rejected'},
    ].map(async spec=>{
      const {width,role,routeId,scheme,mode,freeze}=spec;
      const ctx=await b.newContext({viewport:{width,height:width<600?840:900},colorScheme:scheme,
        reducedMotion:mode==='reduce'?'reduce':'no-preference',serviceWorkers:'block'});
      await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
      await ctx.addInitScript(({mode,freeze})=>{
        localStorage.setItem('ny','0');
        const native=document.startViewTransition;
        if(mode==='unsupported'){Object.defineProperty(document,'startViewTransition',{value:undefined});return;}
        window.vtRuns=[];
        document.startViewTransition=function(cb){
          if(mode==='rejected'){window.vtRuns.push({rejected:true});throw new Error('test fallback');}
          const t=native.call(document,cb), record={t,direction:document.documentElement.dataset.themeWipe,ready:false,finished:false,animations:[]};
          window.vtRuns.push(record);
          t.ready.then(()=>{
            record.ready=true;
            const anim=document.getAnimations().filter(a=>a.animationName?.startsWith('theme-screen-'));
            if(freeze && record.direction==='in' && window.vtRuns.length===1){anim.forEach(a=>{a.pause();a.currentTime=5;});}
            record.animations=anim.map(a=>a.animationName);
            record.anim=anim;
          },()=>{record.skipped=true;});
          t.finished.then(()=>record.finished=true,()=>record.finished=true);
          return t;
        };
      },{mode,freeze});
      const p=await ctx.newPage();p.setDefaultTimeout(7500);
      const errors=[],bad=[];
      p.on('pageerror',e=>errors.push(String(e)));
      p.on('response',x=>{if(x.url().startsWith(origin)&&x.status()>=400)bad.push(x.url());});
      await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
      await p.locator('#btnIntranet').click();await p.locator('[data-demo="'+role+'"]').click();
      const gate=async()=>{
        await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
        if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
      };
      await gate();
      await p.evaluate(k=>setTab(k),routeId);
      assert.equal(await p.locator('#wrap').getAttribute('data-tab'),routeId);
      assert.equal(await p.locator('html').getAttribute('data-theme-wipe'),null);
      assert.equal(await p.evaluate(()=>window.vtRuns?.length||0),0);
      await p.locator('#btnTheme').click();
      const choice=k=>p.locator('#themePanel [data-pre="'+k+'"]');
      const layout=p.locator('#themeLayout');
      const waitLayout=on=>p.waitForFunction(on=>(document.documentElement.dataset.design==='renewed')===on,on);
      const waitPre=k=>p.waitForFunction(k=>document.documentElement.dataset.pre===k,k);
      const waitEnd=()=>p.waitForFunction(()=>!document.documentElement.dataset.themeWipe && !document.querySelector('.theme-screen-wipe-rule'));
      const capture=async (name)=>p.screenshot({path:path.join(output,name+'.png')});
      const readY=()=>p.evaluate(()=>scrollY);
      const checkAnimation=async (i,direction)=>{
        await p.waitForFunction(i=>window.vtRuns[i]?.ready,i);
        const info=await p.evaluate(i=>{const run=vtRuns[i],el=document.documentElement;
          return {direction:run.direction,animations:run.animations,native:
            getComputedStyle(el,'::view-transition-new(root)').animationName,
            lineShadow:getComputedStyle(el,'::view-transition-group(theme-screen-wipe-rule)').boxShadow};},i);
        assert.equal(info.direction,direction);
        assert.ok(info.animations.includes('theme-screen-'+direction));
        assert.ok(info.animations.includes('theme-screen-divider'));
        assert.equal(info.native,'theme-screen-'+direction);
        assert.notEqual(info.lineShadow,'none');
      };

      if(output&&freeze)await capture('before');
      else if(width>390){await p.evaluate(()=>scrollTo(0,320));await p.waitForTimeout(100);}
      await layout.evaluate(e=>e.focus({preventScroll:true}));
      const initialY=await readY();
      await p.keyboard.press('Space');
      await waitLayout(true);
      await waitPre('classic');
      if(mode==='normal'){
        await checkAnimation(0,'in');
        if(freeze){
          for(let i=0;i<18;i++){
            await p.evaluate(t=>{for(const a of vtRuns[0].anim)a.currentTime=t;},5+i*41);
            await capture(String(i).padStart(2,'0'));
          }
          await p.evaluate(()=>{for(const a of vtRuns[0].anim)a.finish();});
        }
      } else {
        assert.equal(await p.locator('html').getAttribute('data-theme-wipe'),null);
        assert.equal(await p.evaluate(()=>window.vtRuns?.length||0),mode==='rejected'?1:0);
      }
      await waitEnd();
      if(freeze)await capture('after');
      assert.equal(await p.locator('#wrap').getAttribute('data-tab'),routeId);
      assert.equal(await p.locator('#themePanel').isVisible(),true);
      assert.ok(await layout.isChecked());
      assert.equal(await layout.evaluate(e=>e===document.activeElement),true);
      assert.equal(await p.evaluate(()=>JSON.parse(store.get(themeKey())).layout),true);
      assert.equal(await p.evaluate(()=>Math.min(Math.max(0,document.documentElement.scrollHeight-innerHeight),scrollY)),Math.min(await p.evaluate(()=>Math.max(0,document.documentElement.scrollHeight-innerHeight)),initialY));

      const chooseScheme=p.locator('#thSchemeSelect');
      // Same effective scheme still saves the user's preference, but doesn't animate.
      let calls=await p.evaluate(()=>window.vtRuns?.length||0);
      await chooseScheme.selectOption(scheme);
      assert.equal(await p.locator('html').getAttribute('data-theme'),scheme);
      assert.equal(await p.evaluate(()=>window.vtRuns?.length||0),calls);
      const otherScheme=scheme==='light'?'dark':'light';
      await chooseScheme.selectOption(otherScheme);
      await p.waitForFunction(s=>document.documentElement.dataset.theme===s,otherScheme);
      if(mode==='normal')await checkAnimation(calls,'in');
      await waitEnd();
      await p.reload({waitUntil:'domcontentloaded'});await gate();
      assert.equal(await p.locator('html').getAttribute('data-pre'),'classic');
      await waitLayout(true);
      assert.equal(await p.locator('html').getAttribute('data-theme'),otherScheme);
      assert.equal(await p.evaluate(()=>window.vtRuns?.length||0),0);
      await p.locator('#btnTheme').click();
      await layout.uncheck();await waitLayout(false);
      if(mode==='normal')await checkAnimation(0,'out');
      await waitEnd();
      assert.equal(await p.locator('html').getAttribute('data-theme'),null);
      assert.equal(await p.evaluate(()=>JSON.parse(store.get(themeKey())).pre),'classic');
      if(mode==='normal'){
        // A logout can leave the login preference key unchanged while clearing the token.
        await p.evaluate(()=>{
          window.__fixtureToken=store.get('token');
          document.querySelector('#themeLayout').click();
          store.del('token');
        });
        await waitEnd();
        assert.equal(await p.locator('html').getAttribute('data-pre'),'classic');
        assert.equal(await p.evaluate(()=>JSON.parse(store.get(themeKey())).pre),'classic');
        assert.equal(await p.evaluate(()=>JSON.parse(store.get(themeKey())).layout),false);
        await p.evaluate(()=>store.set('token',window.__fixtureToken));
        await p.evaluate(()=>{
          document.querySelector('#themeLayout').click();
          document.querySelector('#themePanel [data-pre=pixel]').click();
        });
        await waitPre('pixel');
        await waitEnd();
        assert.equal(await p.locator('html').getAttribute('data-design'),null);
        let count=await p.evaluate(()=>vtRuns.length);
        await choice('style').click();
        await waitPre('style');
        await checkAnimation(count,'in');
        await waitEnd();
        assert.equal(await p.locator('html').getAttribute('data-design'),null);
        await choice('pixel').click();await waitPre('pixel');await waitEnd();
        await p.waitForTimeout(120);
        assert.equal(await p.evaluate(()=>JSON.parse(store.get(themeKey())).pre),'pixel');
      }
      assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);
      console.log('PASS',width,role,routeId,scheme,mode);
      await ctx.close();
    }));
  } finally {await b.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1);});
