const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
(async()=>{
 const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png'};
 const server=http.createServer(async(req,res)=>{try{
   const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
   if(!f.startsWith(root+'/'))throw Error();
   res.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));
 }catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const executablePath=process.env.CHROMIUM,browser=await chromium.launch({...(executablePath?{executablePath}:{}),args:['--no-sandbox']});
 try{
 for(const [role,width,pre,scheme] of [['tm',1440,'classic','light'],['tm',1440,'comic','dark'],['manager',390,'pixel','dark'],['seller',390,'style','light']]){
  const c=await browser.newContext({viewport:{width,height:820},hasTouch:width<600,colorScheme:scheme,serviceWorkers:'block'});await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),errors=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>errors.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="'+role+'"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE&&window.ChartPointer);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.evaluate(([pre,scheme])=>{store.set(themeKey(),JSON.stringify({pre,scheme,layout:true}));themeLoad();},[pre,scheme]);
  await p.locator('#siteBoot .sl-screen').waitFor({state:'hidden'});
  const tip=p.locator('#tip'),openTip=()=>p.waitForFunction(()=>document.querySelector('#tip.on'));
  const visit=async(tab)=>p.evaluate(tab=>{setTab(tab);},tab);
  if(role==='tm'||role==='manager'){
    if(role==='tm'){await visit('reports');await p.locator('#m-reports .rp-top [data-rp=recon]').click();}
    else await visit('recon');
    const chart=p.locator('.rc-plot[data-rc-plot=main]:visible svg.rc-big');
    await chart.waitFor();
    assert.equal(await chart.getAttribute('tabindex'),'0');
    const target=chart.locator('.rp-hit').first(),next=chart.locator('.rp-hit').nth(1);
    const order=[await target.getAttribute('data-tip'),await next.getAttribute('data-tip')];
    await target.scrollIntoViewIfNeeded();
    if(width>600){
      await chart.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
      const r=await target.boundingBox(); assert.ok(r.height>70);
      await target.hover({position:{x:r.width/2,y:45}});
      await openTip();assert.match(await tip.innerText(),/Трафик:/);
      // A queued scroll notification must not remove a preview while the
      // pointer remains over the very same mark.
      const expected=await tip.locator('b').textContent();
      await p.evaluate(()=>{document.dispatchEvent(new Event('scroll'));return new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));});
      assert.equal(await tip.evaluate(el=>el.classList.contains('on')),true,'valid preview survives scroll notification');
      assert.equal(await tip.locator('b').textContent(),expected);
      const oldTop=await tip.evaluate(el=>Number.parseFloat(el.style.top));
      await p.mouse.move(r.x+r.width/2,r.y+80);
      await p.waitForFunction(y=>Math.abs(parseFloat(document.querySelector('#tip').style.top)-y)>10,oldTop);
      await p.mouse.click(r.x+r.width/2,r.y+40);
      await tip.getByText('Данные закреплены').waitFor();
      const pinned=await p.evaluate(()=>ChartPointer.linesFor(document.querySelector('.rc-plot[data-rc-plot=main] svg.rc-big')));
      assert.equal(pinned[0],order[0].split('\n')[0]);
      const n=await next.boundingBox();
      await p.mouse.move(n.x+n.width/2,n.y+30);assert.equal(await tip.locator('b').textContent(),order[0].split('\n')[0]);
      await next.click();await p.waitForFunction(label=>document.querySelector('#tip b').textContent===label,order[1].split('\n')[0]);
      await p.keyboard.press('Escape');
      await p.waitForFunction(()=>!document.querySelector('#tip.on'));
      await chart.focus();await p.keyboard.press('Home');await p.keyboard.press('Enter');await tip.getByText('Данные закреплены').waitFor();
      await p.keyboard.press('Escape');
      await visit('analytics');
      const weekly=p.locator('#m-analytics .an-svg:visible .rp-hit').first();
      await weekly.evaluate(el=>el.closest('svg').scrollIntoView({block:'center',behavior:'instant'}));
      await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      await p.mouse.move(1,1);
      // Preserve the real hover assertion. On failure record only synthetic geometry,
      // so a scroll/rerender race can be distinguished from a hit-target defect.
      await p.evaluate(()=>{
        window.__weeklyPointerDiagnostic=null;
        const listen=e=>{window.__weeklyPointerDiagnostic={
          x:e.clientX,y:e.clientY,type:e.pointerType,target:e.target?.tagName,
          hit:!!e.target?.closest?.('.an-svg .rp-hit')
        };};
        document.addEventListener('pointermove',listen,{capture:true,once:true});
      });
      await weekly.hover();
      try{await openTip();}catch(error){
        console.error('Weekly chart hover diagnostic',JSON.stringify(await weekly.evaluate(el=>{
          const r=el.getBoundingClientRect(), x=r.left+r.width/2,y=r.top+r.height/2;
          const hit=document.elementFromPoint(x,y),svg=el.closest('svg');
          const style=getComputedStyle(el),tip=document.querySelector('#tip');
          return {theme:document.documentElement.dataset.pre,scheme:document.documentElement.dataset.theme,
            rect:{x,y,w:r.width,h:r.height},target:hit?.tagName,hitIsExpected:hit===el,
            pointerEvents:style.pointerEvents,visibility:style.visibility,fill:style.fill,
            pinned:!!window.ChartPointer?.pinnedFor(svg),tipOn:tip?.classList.contains('on'),
            lastPointer:window.__weeklyPointerDiagnostic};
        })));
        throw error;
      }
      assert.match(await tip.innerText(),/Факт за неделю:/);
      if(role==='tm'&&pre==='classic'&&process.env.CHART_UMD){
        await p.addScriptTag({path:process.env.CHART_UMD});
        const cv = p.locator('#canvas-pointer-fixture');
        await p.evaluate(()=>{
           const host=document.querySelector('#m-analytics .an-svg')?.parentElement;
           const c=document.createElement('canvas');c.id='canvas-pointer-fixture'; c.width=420;c.height=210;
           host.prepend(c);new Chart(c,styleAppChart({type:'bar',data:{labels:['01 дек.','02 дек.'],datasets:[{label:'Факт',data:[8,16]}]},options:{responsive:false,animation:false,plugins:{legend:false}}}));
        });
        await cv.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
        const points=await cv.evaluate(e=>Chart.getChart(e).getDatasetMeta(0).data.map(el=>el.getCenterPoint()));
        await cv.hover({position:points[0]});await openTip();assert.match(await tip.innerText(),/Факт: 8/);
        await cv.click({position:points[0]});await tip.getByText('Данные закреплены').waitFor();
        await cv.hover({position:points[1]});assert.match(await tip.innerText(),/Факт: 8/);
        await p.keyboard.press('Escape');await p.waitForFunction(()=>!document.querySelector('#tip.on'));
        await cv.focus();
        await p.waitForFunction(()=>document.activeElement?.id==='canvas-pointer-fixture');
        await p.keyboard.press('End');
        await p.waitForFunction(()=>document.querySelector('#tip.on')?.textContent.includes('Факт: 16'));
        await p.keyboard.press('Enter');
        assert.equal(await cv.evaluate(el=>ChartPointer.linesFor(el)?.[1]),'Факт: 16');
        await tip.getByText('Данные закреплены').waitFor();
        await cv.evaluate(e=>{Chart.getChart(e).destroy();e.remove()});
      }
    }else{
      await target.tap();await openTip();await tip.getByText('Данные закреплены').waitFor();
      await p.waitForTimeout(1900);assert.equal(await tip.locator('b').textContent(),order[0].split('\n')[0]);
      await target.tap();await p.waitForFunction(()=>!document.querySelector('#tip.on'));
    }
    const meta=p.locator('[data-chart-pointer-summary]:visible').first();
    if(await meta.count()){assert.ok(await meta.evaluate(e=>getComputedStyle(e).clipPath.includes('50%')));}
  }else{
    await visit('bonus');
    const jump=p.locator('#sb-jump-days');if(await jump.isVisible())await jump.click();
   const day=p.locator('#sb-chart-days .chart-day[data-tip]:visible').first();await day.waitFor();
    await day.tap();await openTip();assert.match(await tip.innerText(),/Бонус:/);
    await tip.getByText('Данные закреплены').waitFor();
    assert.equal(await p.locator('#sb-day-detail').isVisible(),false);
    await visit('main');await p.waitForFunction(()=>!document.querySelector('#tip.on'));
  }
  assert.deepEqual(errors,[]);
  console.log('PASS',role,width,pre,scheme,'real charts, tracking, fixation, keyboard/touch, no stale floating detail');
  await c.close();
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
