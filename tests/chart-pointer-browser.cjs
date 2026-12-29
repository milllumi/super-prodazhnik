const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
// Opt-in diagnostic only. Never change pointer events, timing or chart state.
function installChartPointerTrace(){
 const cap=96, trace=[], ids=new WeakMap();let nextId=0,lastPointer=null,signature='',lastTip=null,diagnosticErrors=0;
 const id=e=>e instanceof Element?(ids.has(e)?ids.get(e):(ids.set(e,++nextId),nextId)):null;
 const element=e=>e instanceof Element?e:null;
 const charts=[
  ['recon','.rc-plot[data-rc-plot=main] svg.rc-big','.rp-hit'],
  ['weekly','#m-analytics .an-svg','.rp-hit'],
  ['bonus','#sb-chart-days','.chart-day[data-tip]'],
  ['canvas','#canvas-pointer-fixture',null]
 ];
 const add=(type,data)=>{if(trace.length===cap)trace.shift();trace.push({t:Math.round(performance.now()),type,...data});};
 const describe=node=>{
  const e=element(node),point=e?.closest('[data-tip]'),svg=e?.closest('svg');
  return e?{id:id(e),tag:e.localName,point:id(point),svg:id(svg),
   hit:!!e.closest('.rp-hit'),day:!!e.closest('.chart-day'),
   excluded:!!e.closest('.cc-chart,[data-cc-owned],[data-nocap],.print,.dl-export'),
   disabled:!!e.closest('[hidden],[inert]'),boot:!!e.closest('#siteBoot'),
   fixture:e.id==='canvas-pointer-fixture'}:null;
 };
 // Do not read geometry during mouse movement, observer callbacks or scrolling.
 const inventory=()=>charts.map(([name,selector,point])=>[name,
  Array.from(document.querySelectorAll(selector)).slice(0,4)
   .map(e=>[id(e),point?id(e.querySelector(point)):null])]);
 const recordTargets=()=>{const current=inventory(),key=JSON.stringify(current);
  if(key!==signature){signature=key;add('chart-dom',{charts:current});}};
 const tip=document.querySelector('#tip');
 const tipOn=()=>!!tip?.classList.contains('on');
 recordTargets();lastTip=tipOn();add('tip',{on:lastTip,id:id(tip)});
 const safely=fn=>event=>{try{fn(event);}catch(_){diagnosticErrors++;}};
 const passive={capture:true,passive:true};
 document.addEventListener('pointermove',safely(e=>{
  const target=describe(e.target);
  const x=Math.round(e.clientX),y=Math.round(e.clientY),entry={x,y,pointer:e.pointerType,target};
  if(!lastPointer||lastPointer.x!==x||lastPointer.y!==y||lastPointer.target?.id!==target?.id)
   add('pointermove',entry);
  lastPointer=entry;
 }),passive);
 for(const type of ['pointerover','pointerout','pointerdown','pointerup'])
   document.addEventListener(type,safely(e=>{
   const entry={x:Math.round(e.clientX),y:Math.round(e.clientY),pointer:e.pointerType,
    target:describe(e.target),related:describe(e.relatedTarget)};
   add(type,entry);
   if(type==='pointerdown'||type==='pointerup')lastPointer=entry;
  }),passive);
 document.addEventListener('scroll',safely(e=>{
  const el=element(e.target);add('scroll',{target:describe(el),
   x:el?el.scrollLeft:window.scrollX,y:el?el.scrollTop:window.scrollY});
 }),passive);
 const app=document.querySelector('#app');
 const observer=new MutationObserver(safely(records=>{
  if(records.some(r=>r.type==='childList'))recordTargets();
  for(const record of records)if(record.type==='attributes'&&record.target===tip){
   const on=tipOn(),was=String(record.oldValue||'').split(/\s+/).includes('on');
   if(was!==on||lastTip!==on){add('tip',{on,was});lastTip=on;}
  }
 }));
 if(app)observer.observe(app,{childList:true,subtree:true});
 if(tip)observer.observe(tip,{attributes:true,attributeFilter:['class'],attributeOldValue:true});
 const box=e=>{if(!e)return null;const r=e.getBoundingClientRect(),css=getComputedStyle(e);
  return {x:r.x,y:r.y,w:r.width,h:r.height,display:css.display,
   visibility:css.visibility,pointerEvents:css.pointerEvents};};
 window.__chartPointerTestTrace=()=>({
  viewport:[innerWidth,innerHeight],lastPointer,diagnosticErrors,observing:{app:!!app,tip:!!tip},
  hitAtLastPointer:lastPointer?describe(document.elementFromPoint(lastPointer.x,lastPointer.y)):null,
  tip:{id:id(tip),connected:!!tip?.isConnected,on:tipOn(),rect:box(tip)},
  boot:box(document.querySelector('#siteBoot .sl-screen')),
  charts:charts.map(([name,selector,point])=>[name,
   Array.from(document.querySelectorAll(selector)).slice(0,4)
    .map(e=>{const p=point?e.querySelector(point):null;return {
     chart:describe(e),rect:box(e),firstPoint:describe(p),pointRect:box(p)
    };})]),events:trace.slice()
 });
}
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
  const traceChartPointer=process.env.CHART_POINTER_TRACE==='1';
  if(traceChartPointer)try{await p.evaluate(installChartPointerTrace);}
   catch(err){console.error('CHART_POINTER_TRACE unavailable:',err.message);}
  try{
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
      await target.hover({position:{x:r.width/2,y:45}});await openTip();assert.match(await tip.innerText(),/Трафик:/);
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
      await weekly.hover();await openTip();assert.match(await tip.innerText(),/Факт за неделю:/);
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
  }catch(error){
   if(traceChartPointer){
    let diagnosticTimer;
    try{const detail=await Promise.race([
      p.evaluate(()=>window.__chartPointerTestTrace?.()??null),
      new Promise((_,reject)=>{diagnosticTimer=setTimeout(()=>reject(new Error('diagnostic snapshot unavailable')),1500);})
     ]);
     console.error('CHART_POINTER_TRACE',JSON.stringify({role,width,pre,scheme,detail}));}
    catch(traceError){console.error('CHART_POINTER_TRACE unavailable:',traceError.message);}
    finally{clearTimeout(diagnosticTimer);}
   }
   throw error;
  }
  await c.close();
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
