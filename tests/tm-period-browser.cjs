const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+'/'))throw Error();
 res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{
 for(const [width,role,pref] of [[1440,'tm','light'],[390,'tm','dark'],[320,'tm','light'],[1280,'manager','light']]){
  const c=await browser.newContext({viewport:{width,height:960},colorScheme:pref,reducedMotion:'reduce',serviceWorkers:'block'});
  await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  if(width===1440)await c.grantPermissions(['clipboard-write','clipboard-read']);
  await c.addInitScript(()=>{localStorage.setItem('ny','0');window.pngText=[];const fill=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(t,...a){pngText.push(String(t));return fill.call(this,t,...a);};});
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="'+role+'"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  const tab=async t=>{
   if(width>=901)await p.locator('#tabseg [data-tab="'+t+'"]').click();
   else if(await p.locator('#mnav [data-mt="'+t+'"]').isVisible())await p.locator('#mnav [data-mt="'+t+'"]').click();
   else {await p.locator('#mnav [data-mt="__more"]').click();await p.locator('#msheet [data-mt="'+t+'"]').click();}
  };
  await tab('results');
  if(role==='manager'){
   assert.equal(await p.locator('.tp-month').count(),0);
   await tab('days');assert.equal(await p.locator('.tp-days').count(),0);assert.ok(await p.locator('#m-days .dy-spark').isVisible());
   const legacyContract=await p.evaluate(()=>{
     const host=document.createElement('template');
     host.innerHTML=DayPresentation.spark([{dt:'01.12.2026',s:0},{dt:'02.12.2026',s:0},{dt:'03.12.2026',s:126}],new Set(['01.12.2026','03.12.2026']),String,()=> '#345');
     return {group:!!host.content.querySelector('.dy-spark[data-chart-pointer]'),tips:[...host.content.querySelectorAll('[data-tip]')].map(e=>[e.dataset.tip,e.tabIndex]),native:host.content.querySelectorAll('[title]').length};
   });
   assert.deepEqual(legacyContract,{group:true,tips:[
     ['01.12.2026\nФакт: 0%\nПлан: 100%',0],['02.12.2026\nФакт: —\nПлан: 100%',0],['03.12.2026\nФакт: 126%\nПлан: 100%',0]],native:0});
   assert.deepEqual(error,[]);await c.close();console.log('PASS manager: legacy views and shared spark contract');continue;
  }
  const month=p.locator('#m-results .tp-month');
  await month.waitFor();
  assert.ok(await month.locator('.tp-ring').isVisible());
  assert.match(await month.locator('.tp-ring').getAttribute('data-tip'),/Выполнение плана месяца\nФакт: /);
  assert.match(await month.locator('[data-tp-salon]').first().getAttribute('data-tip'),/Прогноз: .*\nЦель: 100%/);
  assert.equal(await month.locator('[data-tp-month-value]').count(),1);
  assert.equal(await month.locator('[data-tp-salon]').count(),await p.evaluate(()=>DATA.salons.length));
  assert.ok(await month.locator('[data-home-task-open=rev]').isVisible());
  await month.locator('.tp-month-data summary').first().click();assert.ok(await month.locator('.tp-month-data details[open] tbody').isVisible());
  await month.locator('.tp-month-data summary').first().click();
  await month.locator('[data-tp-metric]').last().click();assert.equal(await month.locator('[data-tp-metric][aria-pressed=true]').count(),1);
  if(width===1440)await p.screenshot({path:'/tmp/tm-period-live-month.png'});
  await month.locator('[data-tp-salon]').first().click();
  assert.equal(await p.evaluate(()=>SEL),'0');await month.locator('[data-tp-days-nav]').click();
  const day=p.locator('#m-days .tp-day-card');
  await day.waitFor();
  const rows=await p.locator('#m-days table tbody tr').count(), full=await day.locator('[data-tp-day]').count();
  assert.ok(full>=7);
  const recentBox=day.locator('[data-chart-last][data-tp-export-summary]');
  assert.equal(await recentBox.evaluate(e=>{const b=e.getBoundingClientRect();return b.width<=1&&b.height<=1&&getComputedStyle(e).clipPath==='inset(50%)';}),true);
  assert.equal(await day.locator('[data-tp-day-value]').count(),0);
  assert.equal(await day.locator('.tp-plot[data-chart-pointer]').count(),1);
  assert.match(await day.locator('[data-tp-day][data-tip]').first().getAttribute('data-tip'),/^\d\d\.\d\d\.\d{4}\nФакт: .+\nПлан: 100%$/);
  await p.evaluate(()=>document.documentElement.classList.add('xp'));
  assert.ok(await recentBox.evaluate(e=>e.getBoundingClientRect().height>1),'Full-card capture restores the export context');
  await p.evaluate(()=>document.documentElement.classList.remove('xp'));
  await day.locator('[data-tp-period="7"]').click();assert.equal(await day.locator('[data-tp-day]').count(),7);
  assert.equal(await p.locator('#m-days table tbody tr').count(),rows);
  const recent=await day.locator('[data-chart-last]').textContent();
  await day.locator('[data-tp-day]').first().click();
  const first=await day.locator('[data-tp-day][aria-pressed=true]').getAttribute('data-tp-day');
  assert.equal(first,'0');
  await p.keyboard.press('ArrowRight');
  assert.equal(await day.locator('[data-tp-day][aria-pressed=true]').getAttribute('data-tp-day'),'1');
  assert.equal(await p.evaluate(()=>document.activeElement.dataset.tpDay),'1');
  assert.equal(await day.locator('[data-chart-last]').textContent(),recent);
  await day.locator('[data-tp-period="0"]').click();assert.equal(await day.locator('[data-tp-day]').count(),full);
  await p.evaluate(()=>{DIRSEL='phones';document.querySelector('#m-days').innerHTML=daysPane(DATA,aggregate(DATA));bindDays();animate();});
  assert.match(await day.locator('h2').textContent(),/Продажи по дням/);
  assert.ok(await p.locator('#m-days table').isVisible());
  assert.ok(await day.locator('.chart-copy-btn').isVisible());
  const cardCopy=day.locator('.copy-card-action[data-x=img]');
  // Secondary export actions live in the approved compact overflow menu.
  if(!await cardCopy.isVisible()){
    const more=day.locator('.xt .rb-more:not([hidden])');
    await more.click();
    await cardCopy.waitFor({state:'visible'});
    assert.equal(await more.getAttribute('aria-expanded'),'true');
    await p.keyboard.press('Escape');
    await day.locator('.xt .rb-overflow-panel').waitFor({state:'hidden'});
    assert.equal(await more.getAttribute('aria-expanded'),'false');
  }else await cardCopy.waitFor();
  if(width===1440){
   await p.screenshot({path:'/tmp/tm-period-live-days.png'});
   await day.locator('.chart-copy-btn').click();await p.getByText('Диаграмма скопирована',{exact:true}).waitFor();
   assert.ok(await p.evaluate(async()=>{const [item]=await navigator.clipboard.read();return (await item.getType('image/png')).size>1000;}));
   assert.ok(await p.evaluate(()=>pngText.some(s=>s.includes('План:')&&s.includes('Факт:'))));
  }
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'width '+width);
  const finiteMissing=await p.evaluate(()=>{
    const model={all:false,name:'SIM',period:'Декабрь 2026',dim:31,plan:4,f:v=>v+' шт.',stats:[],recent:'',points:[{date:'01.12.2026',value:0},{date:'02.12.2026',value:null},{date:'04.12.2026',value:4}]};
    const detached=document.createElement('div');detached.innerHTML=TMPeriod.daily(model);TMPeriod.bindDay(detached);
    return [...detached.querySelectorAll('[data-tp-day]')].slice(0,4).map(n=>n.getAttribute('data-tip'));
  });
  assert.deepEqual(finiteMissing,['01.12.2026\nФакт: 0 шт.\nПлан: 4 шт.','02.12.2026\nФакт: —\nПлан: 4 шт.',null,'04.12.2026\nФакт: 4 шт.\nПлан: 4 шт.']);
  // Geometry-only fixtures exercise the real renderer and actual loaded theme CSS.
  const scales=await p.evaluate(()=>{
    const fixture=document.createElement('div');
    document.querySelector('#m-days').append(fixture);
    try{
      return [true,false].map(all=>{
        const model={all,name:'Проверка геометрии',period:'Декабрь 2026',dim:31,plan:1000000,f:String,stats:[],recent:'',points:[{date:'01.12.2026',value:-1250000},{date:'02.12.2026',value:1250000}]};
        fixture.innerHTML=TMPeriod.daily(model);TMPeriod.bindDay(fixture);
        const card=fixture.querySelector('.tp-day-card').getBoundingClientRect(),plot=fixture.querySelector('.tp-plot').getBoundingClientRect();
        const labels=[...fixture.querySelectorAll('.tp-gridline span')];
        return {all,labels:labels.map(n=>n.textContent),width:plot.width,contained:labels.every(n=>{const r=n.getBoundingClientRect();return r.left>=plot.right-1&&r.right<=card.right-2;})};
      });
    }finally{fixture.remove();}
  });
  assert.equal(scales.length,2);
  assert.ok(scales.every(s=>s.labels.length>=2&&s.contained&&s.width>0),JSON.stringify(scales));
  assert.deepEqual(error,[]);
  console.log('PASS',width,'TM: salon, month/days, detail table, period, keyboard, copy, no overflow');
  await c.close();
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
