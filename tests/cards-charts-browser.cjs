const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const clean=s=>s.replace(/\s+/gu,' ').trim();
const days=Array.from({length:31},(_,i)=>String(i+1).padStart(2,'0')+'.12.2026');
const salons=['Южный','Парк Хаус','Центральный'],actual=days.map((_,i)=>i>=26?null:i===25?0:(i*17)%47);
const plan=days.map((_,i)=>i===14?null:31+i%7);
const response={salons,cards:[
 {title:'Защита экрана',dir:'Аксессуары',kind:'days',salons,days,plan,v:actual.map(v=>[null,v,null]),tot:[null,7,237],sums:[]},
 {title:'ПЗУ',dir:'Аксессуары',kind:'days',salons,days,plan:days.map(()=>null),v:actual.map(v=>[null,v,null]),tot:[null,7,237],sums:[]},
 {title:'Конверсия',dir:'Услуги',kind:'days',salons,days,plan:[],pct:true,v:actual.map(v=>[null,v,null]),tot:[null,7,23.7],sums:[]}
]};
(async()=>{
const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+'/'))throw Error();
 res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {}),args:['--no-sandbox']});
try {
 for(const [width,touch,preset,scheme,role='tm'] of [[1440,false,'classic','light'],[390,true,'pixel','dark'],[320,true,'comic','light'],[1440,false,'style','dark'],[390,true,'classic','light','manager']]){
  const c=await browser.newContext({viewport:{width,height:900},hasTouch:touch,isMobile:touch,colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:true});
  await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>{localStorage.setItem('ny','0');Object.defineProperty(window,'ClipboardItem',{value:undefined,configurable:true});});
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="'+role+'"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.evaluate(([pre,scheme])=>{store.set(themeKey(),JSON.stringify({pre,scheme,layout:true}));themeLoad();},[preset,scheme]);
  await p.evaluate(response=>{const base=api;api=(q,o)=>q.action==='cards_get'&&q.by==='salons'?Promise.resolve(response):base(q,o);},response);
  const go=async key=>{
   if(width>=1024)await p.locator('#tabnav [data-tab="'+key+'"]').click();
   else{await p.locator('#mnav [data-mt="__more"]').click();await p.locator('#msheet [data-mt="'+key+'"]').click();}
   await p.waitForFunction(key=>WRAP.dataset.tab===key,key);
  };
  await go('cards');
  const view=p.locator('#m-cards'),a=view.locator('.cc-card').first(),plot=a.locator('.cc-plot');
  await plot.locator('.cc-grid').first().waitFor({state:'attached'});
  assert.equal(await a.locator('.cc-readout,[data-cc-select],[data-chart-last]').count(),0);
  assert.equal(await plot.getAttribute('data-cc-date'),'26.12');
  assert.match(await plot.getAttribute('data-cc-fact'),/^0\s+шт$/);
  assert.match(await plot.getAttribute('data-cc-plan'),/^35\s+шт$/);
  assert.equal(await plot.locator('.cc-bar').count(),26); // zero is a point, null days are not
  assert.match(await plot.locator('.cc-plan-line').getAttribute('d'),/^M.* C.* M.* C/);
  const fitted=await plot.locator('.cc-trend-line').getAttribute('d');
  assert.equal(fitted.match(/ C/g).length,25);
  assert.equal(fitted.match(/M/g).length,1,'no solid connection or extrapolation over future null days');
  assert.match(await plot.locator('.cc-trend-line').evaluate(e=>getComputedStyle(e).strokeDasharray),/7px.*5px/);
  assert.notEqual(await plot.locator('.cc-plan-line').evaluate(e=>getComputedStyle(e).strokeDasharray),
    await plot.locator('.cc-trend-line').evaluate(e=>getComputedStyle(e).strokeDasharray));
  assert.notEqual(fitted,await plot.locator('.cc-plan-line').getAttribute('d'));
  assert.match(await a.locator('.cc-key-trend').innerText(),/Тренд/);
  assert.ok(await plot.locator('.cc-x').count()<31);
  assert.deepEqual(await p.evaluate(()=>CardsCharts.trend([null,2,0,4,null,0,0,null,5])),[[{i:1,v:2},{i:2,v:1},{i:3,v:2}],[{i:5,v:0},{i:6,v:0}]]);
  assert.deepEqual(await p.evaluate(()=>CardsCharts.trend([null,0,null])),[]);
  assert.equal(await p.evaluate(()=>DailyChart.curve([0,2,1,null,1,1,null],i=>i,v=>v).d.match(/M/g).length),2);
  const [lastX]=await plot.locator('.cc-x').allTextContents().then(x=>x.slice(-1));assert.equal(lastX,'31.12');
  const graph=a.locator(':scope > .xt .chart-copy-btn'),card=a.locator(':scope > .xt [data-x=img]');
  await graph.waitFor();assert.equal(await graph.innerText(),'График');
  assert.ok(await graph.evaluate(e=>e.scrollWidth<=e.clientWidth+1),'graph caption must fit inside the button');
  assert.equal(await card.innerText(),'Карточка');
  assert.equal(await a.locator('.chart-copy-btn').count(),1);
  assert.equal(await a.locator(':scope > .xt [data-x=txt]').innerText(),'Текст');
  assert.equal(await a.locator(':scope > .xt [data-x=xl]').innerText(),'Excel');
  const names=await a.locator('.rp-sn').allTextContents();assert.deepEqual(names,['Центральный','Парк Хаус','Южный']);
  const b0=await plot.boundingBox();
  const tooltip=a.locator('[data-cc-tooltip]'),guide=plot.locator('[data-cc-crosshair]');
  await plot.focus();await p.keyboard.press('End');
  assert.equal(await plot.getAttribute('data-cc-date'),'26.12','keyboard preview leaves selected metrics untouched');
  assert.match(clean(await tooltip.innerText()),/31\.12.*Факт: —/);
  await p.keyboard.press('Enter');
  assert.equal(await plot.getAttribute('data-cc-date'),'31.12');
  assert.match(clean(await a.locator('[data-cc-status]').innerText()),/31\.12.*Факт: —.*План: 33 шт/);
  const b1=await plot.boundingBox();assert.ok(Math.abs((b1.y-b0.y))<1&&Math.abs(b1.height-b0.height)<1,'chart shifts across selections');
  assert.ok(b1.height>=218,'freed space enlarges actual plot');
  await p.keyboard.press('Home');
  assert.equal(await plot.getAttribute('data-cc-date'),'31.12');
  await p.keyboard.press('Space');assert.equal(await plot.getAttribute('data-cc-date'),'01.12');
  await p.keyboard.press('Escape');
  assert.equal(await plot.getAttribute('data-cc-date'),'26.12');
  assert.equal(await tooltip.isVisible(),false);
  await plot.scrollIntoViewIfNeeded();
  await plot.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const screen=await plot.evaluate(e=>{const bar=e.querySelector('[data-cc-bar="3"]'),b=bar.getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2];});
  if(!touch){
    const nextPaint=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(r)));
    await p.mouse.move(...screen);
    await nextPaint();
    assert.match(clean(await tooltip.innerText()),/04\.12.*Факт: 4 шт/);
    const pt1=await tooltip.boundingBox(),x=await guide.getAttribute('x1');
    await p.mouse.move(screen[0],screen[1]-45);
    await nextPaint();
    const pt2=await tooltip.boundingBox();
    assert.ok(Math.abs(pt2.y-pt1.y)>20,'tooltip follows cursor Y even on same date');
    assert.equal(await guide.getAttribute('x1'),x,'crosshair snaps to date');
    // Reverse the pointer movement on the same date; the tip must not get stuck at a side-flip boundary.
    await p.mouse.move(screen[0],screen[1]);
    await nextPaint();
    const ptBack=await tooltip.boundingBox();
    assert.ok(Math.abs(ptBack.y-pt1.y)<=2,'tooltip position is reversible for the same pointer coordinates');
    await p.mouse.move(screen[0],screen[1]-45);
    assert.equal(await plot.getAttribute('data-cc-date'),'26.12','hover does not change export context');
    assert.equal(await a.locator('[data-cc-shop-date]').innerText(),'26.12','hover does not change salon context');
    const frame=await a.locator('.cc-frame').boundingBox();
    assert.ok(pt2.x>=frame.x&&pt2.x+pt2.width<=frame.x+frame.width+1&&pt2.y>=frame.y&&pt2.y+pt2.height<=frame.y+frame.height+1);
    await nextPaint();
    // A synchronous burst must use the final coordinates once, and stale work
    // must not reopen a tooltip after leave or replace a keyboard preview.
    const burst=await plot.evaluate(async(svg,[x,y])=>{
      const tip=svg.parentElement.querySelector('[data-cc-tooltip]');
      const original=svg.getScreenCTM;
      let reads=0;
      const frame=()=>new Promise(r=>requestAnimationFrame(r));
      const move=(a,b)=>svg.dispatchEvent(new PointerEvent('pointermove',{clientX:a,clientY:b,pointerType:'mouse',bubbles:true}));
      svg.getScreenCTM=function(){reads++;return original.call(this);};
      try{
        for(let i=0;i<12;i++)move(x,y-i);
        const immediate=reads;
        await frame();
        const painted=reads,last=tip.textContent;
        move(x,y);
        svg.dispatchEvent(new PointerEvent('pointerleave',{pointerType:'mouse'}));
        await frame();
        const afterLeave=reads,hidden=tip.hidden;
        move(x,y);
        svg.dispatchEvent(new KeyboardEvent('keydown',{key:'End',bubbles:true,cancelable:true}));
        await frame();
        const afterKeyboard=reads,keyboard=tip.textContent;
        svg.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
        return {immediate,painted,last,afterLeave,hidden,afterKeyboard,keyboard};
      }finally{delete svg.getScreenCTM;}
    },screen);
    assert.equal(burst.immediate,0,'hover burst defers geometry to the next frame');
    assert.equal(burst.painted,1,'twelve pointer events resolve geometry only once');
    assert.match(clean(burst.last),/04\.12.*Факт: 4 шт/);
    assert.equal(burst.afterLeave,1,'pointerleave cancels pending geometry');
    assert.equal(burst.hidden,true,'pointerleave cannot reopen a stale tooltip');
    assert.equal(burst.afterKeyboard,1,'keyboard cancels queued hover');
    assert.match(clean(burst.keyboard),/31\.12.*Факт: —/);
  }
  if(touch)await p.touchscreen.tap(...screen);else await p.mouse.click(...screen);
  assert.equal(await plot.getAttribute('data-cc-date'),'04.12');
  assert.match(clean(await a.locator('[data-cc-tooltip]').innerText()),/Факт: 4 шт.*План: 34 шт/);
  assert.equal(await a.locator('[data-cc-shop-date]').innerText(),'04.12');
  assert.match(await tooltip.innerText(),/День закреплён/);
  if(!touch){
    const pinned=await guide.getAttribute('x1');
    await p.mouse.move(screen[0]+34,screen[1]-40);await p.mouse.move(0,0);
    assert.equal(await a.locator('[data-cc-shop-date]').innerText(),'04.12');
    assert.equal(await guide.getAttribute('x1'),pinned);
    assert.equal(await tooltip.isVisible(),true,'pin survives pointer leave');
  }
  const zeroPoint=await plot.evaluate(e=>{const b=e.querySelector('[data-cc-bar="25"]').getBoundingClientRect();return [b.x+b.width/2,b.y-8];});
  if(touch)await p.touchscreen.tap(...zeroPoint);else await p.mouse.click(...zeroPoint);
  assert.equal(await plot.getAttribute('data-cc-date'),'26.12','zero day has a full-width selectable slot');
  assert.match(clean(await tooltip.innerText()),/Факт: 0 шт/);
  if(touch)await p.touchscreen.tap(...zeroPoint);else await p.mouse.click(...zeroPoint);
  assert.equal(await tooltip.isVisible(),false,'repeat click unpins');
  assert.equal(await guide.getAttribute('visibility'),'hidden');
  const sheets=await a.evaluate(el=>cardSheets(el));
  assert.equal(sheets.find(o=>o.name==='График 1').rows.length,32);
  assert.deepEqual(sheets.find(o=>o.name==='График 1').rows[26].slice(0,3),['26.12',0,35]);
  assert.equal(await a.locator('[data-tg]').count(),0);
  assert.equal(await a.locator('[data-card-export-data]').isVisible(),false);
  assert.ok(sheets.some(x=>x.rows?.[0]?.[0]==='Дата'&&x.rows[0].includes('План на день')));
  const b=view.locator('.cc-card').nth(1),d=view.locator('.cc-card').nth(2);
  assert.equal(await b.locator('.cc-plan-line,[data-cc-plan]').count(),0);
  assert.match(await d.locator('.cc-plot').getAttribute('data-cc-fact'),/^0%$/);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  if(process.env.CARDS_SHOTS){await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:path.join(process.env.CARDS_SHOTS,'cards-charts-'+width+'.png')});}
  const download=p.waitForEvent('download');await graph.click();
  const saved=await download,bytes=await fs.readFile(await saved.path());
  assert.deepEqual([...bytes.slice(0,8)],[137,80,78,71,13,10,26,10]);assert.ok(bytes.length>800);
  if(role==='tm'){
    await go('reports');
    assert.equal(await p.locator('#m-reports .cc-card:not(.sd-card)').count(),0);
    await p.locator('#m-reports svg.rp-svg').first().waitFor();
  }else assert.equal(await p.evaluate(()=>tabsFor(ROLE,DATA).some(([t])=>t==='reports')),false);
  assert.deepEqual(error,[]);
  console.log('PASS',width,preset,scheme,role,'31 dates, no jump, touch/keyboard day, null/zero, plan/trend, workbook & PNG');
  await c.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
