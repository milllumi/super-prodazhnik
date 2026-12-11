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
    for(const [width,preset,scheme,timing,sizing] of [[1440,'classic','light','0.18s','2px'],[390,'pixel','dark','0.16s','3px'],[1440,'style','dark','0.19s','2px'],[320,'comic','light','0.145s','3px']]){
      const c=await b.newContext({viewport:{width,height:900},colorScheme:scheme,reducedMotion:'no-preference',serviceWorkers:'block'});
      await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
      await c.addInitScript(()=>localStorage.setItem('ny','0'));
      const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
      await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
      await p.locator('#btnIntranet').click();await p.locator('[data-demo="tm"]').click();
      await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
      if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
      await p.locator('#btnTheme').click();await p.locator('#themePanel [data-pre="'+preset+'"]').click();await p.locator('#thX').click();
      await p.waitForFunction(()=>!document.documentElement.hasAttribute('data-theme-wipe'));
      await p.evaluate(()=>{
        window.trace=[];
        new MutationObserver(rs=>rs.forEach(r=>[...r.addedNodes].forEach(el=>{
          if(!el.matches?.('.report-route-cue'))return;
          const s=getComputedStyle(el);
          trace.push([s.animationName,s.animationDuration,s.height,s.pointerEvents,el.getAttribute('aria-hidden')]);
        }))).observe(document.body,{childList:true});
      });
      const visit=async(route,cues)=> {
        await p.evaluate(k=>{scrollTo(0,0);setTab(k);},route);
        await p.waitForFunction(v=>window.trace.length>=v,cues);
        await p.waitForTimeout(275);
        assert.equal(await p.locator('.report-route-cue').count(),0);
        assert.equal(await p.evaluate(()=>trace.length),cues);
      };
      await visit('cards',1);
      await visit('dl',2);
      assert.deepEqual(await p.evaluate(()=>trace.slice(0,2)),Array.from({length:2},()=>['reportRouteCue',timing,sizing,'none','true']));
      const shapes=()=>p.evaluate(()=>{
        const panel=document.querySelector('#m-dl');
        return [panel,...panel.querySelectorAll('.card,.bnc,.bnc-body,.dlc,.fade')].filter(e=>e.getClientRects().length).map(e=>{
          const s=getComputedStyle(e),r=e.getBoundingClientRect();
          return [s.animationName,s.opacity,s.transform,r.x,r.y,r.width,r.height];
        });
      });
      const refresh=async()=>{
        await p.evaluate(()=>setTab('dl'));
        const native=p.locator('#m-dl [data-dlv="bonus"]');
        await native.focus();await p.keyboard.press('Space'); // Keyboard interaction remains native.
        await native.evaluate(e=>{if(e!==document.activeElement)throw Error('Focus moved after same-report switch');});
        await p.waitForTimeout(50);
        const first=await shapes();
        assert.ok(first.length>1);
        assert.ok(first.every(([a,o,t])=>a==='none'&&o==='1'&&t==='none'),JSON.stringify(first.filter(([a,o,t])=>a!=='none'||o!=='1'||t!=='none')));
        await p.waitForTimeout(705);
        assert.deepEqual(await shapes(),first,'No late geometry jump or inherited delay');
        assert.equal(await p.evaluate(()=>trace.length),2,'no replay on same route, refresh or report group');
      };
      await refresh();
      await p.evaluate(()=>{const root=document.documentElement;root.dataset.themeWipe='in';setTab('forecast');});
      await p.waitForTimeout(275);
      assert.equal(await p.evaluate(()=>trace.length),2,'existing wipe and cue are mutually exclusive');
      await p.evaluate(()=>delete document.documentElement.dataset.themeWipe);
      await p.emulateMedia({reducedMotion:'reduce'});
      await visit('cards',2);
      const s=await p.locator('#m-cards').evaluate(e=>[getComputedStyle(e).animationName,getComputedStyle(e).opacity]);
      assert.deepEqual(s,['none','1']);
      await p.emulateMedia({reducedMotion:'no-preference'});
      await p.evaluate(()=>{setTab('dl');setTab('cards');setTab('dl');});
      await p.waitForFunction(()=>trace.length===3);
      await p.waitForTimeout(280);
      assert.equal(await p.evaluate(()=>trace.length),3,'rapid routes play only the last cue');
      // A stable cue uses CSS animation, not an unconditional geometry loop.
      const motion=await p.evaluate(async()=>{
        const wait=ms=>new Promise(r=>setTimeout(r,ms));
        const fixture=document.createElement('section');fixture.id='m-cue-fixture';fixture.dataset.reportMotion='';
        fixture.style.cssText='position:fixed;left:8px;top:110px;width:220px;height:120px';
        document.body.append(fixture);
        const box=fixture.getBoundingClientRect.bind(fixture);let reads=0;
        fixture.getBoundingClientRect=()=>{reads++;return box();};
        const cue=()=>document.querySelector('.report-route-cue');
        try{
          ReportMotion.show('dl','cue-fixture','manager');await wait(80);
          const stable=reads,shown=!!cue(),before=cue()?.style.left;
          fixture.style.left='28px';document.dispatchEvent(new Event('scroll'));await wait(40);
          const moved=!!cue()&&cue().style.left!==before;
          fixture.insertAdjacentHTML('beforeend','<div data-sl-report>fixture pending</div>');await wait(50);
          const cancelled=!cue();
          return {stable,shown,moved,cancelled};
        }finally{fixture.remove();}
      });
      assert.ok(motion.stable>=1&&motion.stable<=4,JSON.stringify(motion));
      assert.ok(motion.shown&&motion.moved&&motion.cancelled,JSON.stringify(motion));
      // Reparent, detach and late boot host changes must be handled during the cue.
      const context=await p.evaluate(async()=>{
        const frame=()=>new Promise(r=>requestAnimationFrame(r));
        const settle=async()=>{await frame();await frame();await frame();};
        const results={};
        const originalBoot=document.getElementById('siteBoot');
        if(originalBoot)originalBoot.id='siteBoot-fixture-original';
        try{
          for(const kind of ['move','detach','replace','hide-new-parent','boot-insert','boot-screen-replace']){
            const a=document.createElement('div'),b=document.createElement('div'),pane=document.createElement('section');
            a.style.cssText='position:fixed;left:8px;top:110px';
            b.style.cssText='position:fixed;left:40px;top:140px';
            pane.id='m-cue-context';pane.dataset.reportMotion='';
            pane.style.cssText='width:220px;height:120px';
            a.append(pane);document.body.append(a,b);
            let host=null;
            if(kind==='boot-screen-replace'){
              host=document.createElement('div');host.id='siteBoot';host.innerHTML='<div class="sl-screen" hidden></div>';document.body.append(host);
            }
            const cue=()=>document.querySelector('.report-route-cue');
            try{
              ReportMotion.show('dl','cue-context','manager');await settle();
              const shown=!!cue(),start=cue()?.style.left;
              if(kind==='move')b.append(pane);
              if(kind==='detach')a.remove();
              if(kind==='replace')pane.replaceWith(pane.cloneNode());
              if(kind==='hide-new-parent'){b.append(pane);await frame();b.hidden=true;}
              if(kind==='boot-insert'){host=document.createElement('div');host.id='siteBoot';host.innerHTML='<div class="sl-screen"></div>';document.body.append(host);}
              if(kind==='boot-screen-replace')host.innerHTML='<div class="sl-screen"></div>';
              await settle();
              results[kind]=shown&&(kind==='move'?!!cue()&&cue().style.left!==start:!cue());
            }finally{window.dispatchEvent(new Event('pagehide'));a.remove();b.remove();host?.remove();}
          }
          return results;
        }finally{if(originalBoot)originalBoot.id='siteBoot';}
      });
      assert.deepEqual(context,{'move':true,'detach':true,'replace':true,'hide-new-parent':true,'boot-insert':true,'boot-screen-replace':true});
      assert.deepEqual(error,[]);
      console.log('PASS',width,preset,scheme,'stable route/subview, keyboard focus, finite themed cue, no cue during wipe, reduced motion');
      await c.close();
    }
  }finally{await b.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1);});
