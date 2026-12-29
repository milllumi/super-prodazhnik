'use strict';
const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const shotDir=process.env.SUPER_CARD_SHOTS;
const salons=['Ильича','Кукмор','Ленина'],days=Array.from({length:31},(_,i)=>String(i+1).padStart(2,'0')+'.12.2026');
const daily=[[0,7,3],[0,4,1],[0,9,4],[0,0,0],[0,6,2],[0,10,5],[0,5,2],[0,8,3],[0,7,3]];
const outlets={salons,by:'salons',cards:[{title:'Проверка Super Card',dir:'Телефоны',kind:'days',salons,days,plan:days.map(()=>10),v:days.map((_,i)=>daily[i]||[null,null,null]),tot:salons.map((_,j)=>daily.reduce((sum,row)=>sum+row[j],0)),sums:[]}]};
const employees={salons,by:'emp',cards:[{title:'Проверка сотрудников',dir:'Телефоны',kind:'emp',rows:[{name:'Сотрудник А',days:2,n:4}],total:4}]};
const sim={name:'Контроль SIM',grid:[['Торговая точка','Базовые ТП','Bundle','Итого'],['Ильича','2','3','5'],['Кукмор','0','4','4']]};
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
   const u=new URL(req.url,'http://127.0.0.1'),f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
   if(!f.startsWith(root+'/'))throw Error('invalid path');
   res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');
   res.end(await fs.readFile(f));
 }catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
  browser=await chromium.launch({...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{}),args:['--no-sandbox']});
  if(shotDir)await fs.mkdir(shotDir,{recursive:true});
  const cases=shotDir?[1440,390,320].flatMap(width=>['classic','pixel','style','comic'].flatMap(preset=>['light','dark'].map(scheme=>[width,preset,scheme]))):[[1440,'classic','light'],[390,'pixel','dark'],[320,'comic','light'],[1440,'style','dark']];
  for(const [width,preset,scheme] of cases){
   const mobile=width<680,c=await browser.newContext({viewport:{width,height:900},hasTouch:mobile,isMobile:mobile,colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block'});
   try{
    await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
    await c.addInitScript(()=>localStorage.setItem('ny','0'));
    const p=await c.newPage(),errors=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>errors.push(e.message));
    await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
    await p.locator('#btnIntranet').click();await p.locator('[data-demo="tm"]').click();
    await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
    if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
    await p.evaluate(([pre,scheme])=>{store.set(themeKey(),JSON.stringify({pre,scheme,layout:true}));themeLoad();},[preset,scheme]);
    await p.evaluate(({outlets,employees,sim})=>{
      const base=api;api=(q,o)=>q.action==='cards_get'?Promise.resolve(q.by==='emp'?employees:outlets):q.action==='tm_report'&&q.name==='sim'?Promise.resolve(sim):base(q,o);
    },{outlets,employees,sim});
    const go=async key=>{
      if(width>=1024)await p.locator('#tabnav [data-tab="'+key+'"]').click();
      else{await p.locator('#mnav [data-mt="__more"]').click();await p.locator('#msheet [data-mt="'+key+'"]').click();}
      await p.waitForFunction(k=>WRAP.dataset.tab===k,key);
    };
    const assertDateSpacing=async card=>{
      await p.evaluate(async()=>{if(document.fonts)await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
      const axes=await card.locator('.cc-plot .cc-x').evaluateAll(nodes=>nodes.map(n=>{const b=n.getBoundingClientRect();return {text:n.textContent,index:Number(n.dataset.ccAxis),left:b.left,right:b.right};}));
      assert.ok(axes.length>=2,'first and last date remain visible');
      const source=await card.locator('[data-cards-chart]').evaluate(e=>JSON.parse(e.dataset.cardsChart).labels);
      assert.equal(axes[0].index,0,'first date is retained');
      assert.equal(axes.at(-1).index,source.length-1,'last date is retained');
      for(let i=1;i<axes.length;i++)assert.ok(axes[i].left>=axes[i-1].right+3,'date labels must not collide: '+JSON.stringify({width,preset,scheme,axes}));
    };
    const capture=async(name,card)=>{if(!shotDir)return;await card.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await card.screenshot({path:path.join(shotDir,[width,preset,scheme,name].join('-')+'.png'),animations:'disabled'});};
    await go('reports');
    const reports=p.locator('#m-reports'),body=reports.locator('#rpBody'),legacy=body.locator('.sd-card .cc-plot .cc-grid').first();
    await legacy.waitFor({state:'attached'});
    assert.ok(await body.locator('.sd-card .cc-plot').first().getAttribute('data-cc-date'),'legacy chart has selected day');
    const select=async key=>{
      const b=reports.locator('[data-rp="'+key+'"]');
      if(await b.isVisible())await b.click();else await reports.locator('#rpKind').selectOption(key);
      await p.waitForFunction(k=>RPT===k,key);
    };
    assert.equal(await body.getAttribute('data-super-card-view'),null);
    assert.equal(await body.locator('[data-super-card]').count(),0);
    await select('cards');
    const day=body.locator('.cc-card[data-super-card]').first();
    await day.locator('.cc-plot').waitFor();
    assert.equal(await body.getAttribute('data-super-card-view'),'');
    assert.equal(await day.locator('.cc-shops').isVisible(),!mobile);
    assert.deepEqual(await day.locator('.rp-sn').allTextContents(),['Кукмор','Ленина','Ильича']);
    assert.deepEqual(await day.locator('.xt button:visible').allTextContents(),['График','Карточка','Текст','Excel']);
    assert.equal(await day.locator('.cc-bar.cc-latest').count(),1);
    assert.equal(await day.locator('.cc-plot').getAttribute('data-cc-fact'),'10\u00a0шт');
    const sheets=await day.evaluate(e=>cardSheets(e));
    assert.ok(sheets.some(s=>s.rows?.[0]?.[0]==='Дата'&&s.rows[0].includes('План на день')),'embedded Cards retains raw Excel data');
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await assertDateSpacing(day);
    await capture('reports',day);
    await body.locator('[data-cpg="emp"]').click();
    await body.locator('.rp-emp').first().waitFor();
    await go('cards');
    const standalone=p.locator('#m-cards');
    await standalone.locator('[data-super-card] .cc-plot').first().waitFor();
    assert.equal(await standalone.locator('[data-cpg="salons"]').getAttribute('aria-pressed'),'true');
    await assertDateSpacing(standalone.locator('[data-super-card]').first());
    await capture('cards',standalone.locator('[data-super-card]').first());
    await go('reports');
    await body.locator('.rp-emp').first().waitFor();
    assert.equal(await body.locator('[data-cpg="emp"]').getAttribute('aria-pressed'),'true');
    await body.locator('[data-cpg="salons"]').click();
    await day.locator('.cc-plot').waitFor();
    await select('details');await legacy.waitFor({state:'attached'});
    assert.ok(await body.locator('.sd-card .cc-plot').first().getAttribute('data-cc-date'),'legacy chart rebinds after returning from Cards');
    assert.equal(await body.getAttribute('data-super-card-view'),null);
    assert.equal(await body.locator('[data-super-card],.cc-card:not(.sd-card)').count(),0);
    await select('sim');await body.locator('.rp-meta').getByText('Контроль SIM',{exact:true}).waitFor();
    const simTable=body.locator('.rp-tb table');await simTable.waitFor();
    assert.deepEqual(await simTable.locator('tbody tr').allTextContents(),await p.evaluate(()=>{const el=document.createElement('div');el.innerHTML=rpGrid([['Торговая точка','Базовые ТП','Bundle','Итого'],['Ильича','2','3','5'],['Кукмор','0','4','4']],{});return [...el.querySelectorAll('tbody tr')].map(r=>r.textContent);}));
    assert.equal(await simTable.locator('tbody tr').count(),2);
    assert.equal(await body.getAttribute('data-super-card-view'),null);
    assert.equal(await body.locator('[data-super-card]').count(),0);
    await go('analytics');
    const pace=p.locator('#m-analytics [data-an-tab="pace"]');
    if(await pace.isVisible())await pace.click();
    const analytics=p.locator('#m-analytics #anPace .cc-card[data-super-card]').first(),plot=analytics.locator('.cc-plot');
    await plot.waitFor();
    assert.equal(await plot.getAttribute('tabindex'),'0','Analytics graph must bind keyboard and pointer handlers');
    await plot.focus();await p.keyboard.press('Home');await p.keyboard.press('Enter');
    assert.equal(await plot.getAttribute('data-cc-date'),await plot.locator('.cc-x').first().textContent());
    assert.equal(await analytics.locator('[data-cc-tooltip]').isVisible(),true);
    await p.keyboard.press('Escape');
    assert.equal(await analytics.locator('[data-cc-tooltip]').isVisible(),false);
    const visual=await analytics.evaluate(el=>{
      const chart=el.querySelector('.cc-chart'),svg=chart.querySelector('.cc-plot'),shops=el.querySelector('.cc-shops'),frame=chart.querySelector('.cc-frame');
      const sr=[...chart.querySelectorAll('span.cc-sr')].every(x=>{const s=getComputedStyle(x);return s.position==='absolute'&&s.width==='1px'&&s.height==='1px'&&s.overflow==='hidden';});
      return {sr,trend:getComputedStyle(svg.querySelector('.cc-trend-line')).fill,plan:getComputedStyle(svg.querySelector('.cc-plan-line')).fill,frame:getComputedStyle(frame).position,layout:getComputedStyle(chart.parentElement).display,shops:getComputedStyle(shops).display,axis:getComputedStyle(svg.querySelector('.cc-axis')).fill};
    });
    assert.ok(visual.sr,'screen-reader instructions must stay out of the visual layout');
    assert.equal(visual.trend,'none','trend is an unfilled line');
    assert.equal(visual.plan,'none','plan is an unfilled line');
    assert.equal(visual.frame,'relative','tooltip is contained by its own plot');
    assert.equal(visual.layout,'grid','Analytics shares the Cards layout foundation');
    assert.equal(visual.shops==='none',mobile);
    assert.notEqual(visual.axis,'rgb(0, 0, 0)','axis uses the themed muted color');
    await assertDateSpacing(analytics);
    await capture('analytics',analytics);
    assert.deepEqual(errors,[]);
    console.log('PASS Reports Cards isolation, independent modes, zero outlet, exports, legacy details/SIM',width,preset,scheme);
   }finally{await c.close();}
  }
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exit(1);});
