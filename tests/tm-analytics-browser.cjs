const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const clean=s=>s.replace(/\s+/gu,' ').trim();
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+'/'))throw Error();
 res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {}),args:['--no-sandbox']});
 try{
 for(const [width,scheme,preset,role] of [[1440,'light','style','tm'],[1024,'dark','classic','tm'],[390,'dark','pixel','tm'],[320,'light','comic','tm'],[1440,'light','comic','manager']]){
  const c=await b.newContext({viewport:{width,height:900},colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block'});await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="'+role+'"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.locator('#btnTheme').click();await p.locator('#themePanel [data-pre="'+preset+'"]').click();await p.locator('#thX').click();
  await p.evaluate(()=>{
   const x={key:'phones',label:'Телефоны',unit:'₽',fact:25,plan:300,planDay:11,days:[{d:'01.12.2026',v:25},{d:'02.12.2026',v:0},{d:'03.12.2026',v:null}]};
   const y={key:'sim',label:'Сим',unit:'шт',fact:1,plan:60,planDay:2,days:[{d:'01.12.2026',v:1},{d:'02.12.2026',v:0}]};
   paint({...DATA,month:'Декабрь 2026',daysPassed:1,daysInMonth:30,salons:[{name:'Тест',dirs:[x,y]}],today:4});
  });
  const nav=p.locator(width>=901?'#tabseg [data-tab=analytics]':'#mnav [data-mt=analytics]');
  if(await nav.isVisible())await nav.click();
  else{await p.locator('#mnav [data-mt=__more]').click();await p.locator('#msheet [data-mt=analytics]').click();}
  const view=p.locator('#m-analytics'), tab=id=>view.locator('[data-an-tab='+id+']');
  const summary=view.locator('[data-an-headline]'), pace=view.locator('#anPace');
  if(role!=='tm'){
   assert.equal(await view.getByRole('tab').count(),2);
   assert.equal(await view.locator('#anContrib,#anSim').count(),0);
   await pace.locator('button[data-anp=sim]').click();
   assert.match(clean(await pace.locator('[data-chart-last]').innerText()),/2-е число.*План 2 шт.*Факт 0 шт/);
   assert.deepEqual(error,[]);
   console.log('PASS',width,scheme,preset,role,'existing pace report and role restrictions');
   await c.close();
   continue;
  }
  assert.match(clean(await summary.innerText()),/25 ₽.*20 ₽.*125%/);
  assert.equal(await pace.locator('[data-chart-last]').count(),0,'no last-day banner on cumulative sales');
  const weeklyChart=pace.locator('.an4-grid > .an4-surface').first(),dailyChart=pace.locator('.cc-card[data-super-card]').first();
  assert.match(await weeklyChart.locator('path.chart-plan-curve').getAttribute('d'),/^M.* C/);
  assert.match(await dailyChart.locator('path.cc-plan-line.chart-plan-curve').getAttribute('d'),/^M.* C/);
  assert.equal(await dailyChart.locator('.cc-plot').getAttribute('data-cc-date'),'02.12');
  assert.equal(clean(await dailyChart.locator('.cc-plot').getAttribute('data-cc-fact')),'0 ₽');
  const weekly=pace.locator('details[data-an-weekly]');
  assert.equal(await weekly.evaluate(e=>e.open),false);
  await weekly.locator('summary').click();assert.ok(await weekly.locator('table').isVisible());
  await pace.locator('select[data-anp]').selectOption('sim');
  assert.match(clean(await summary.innerText()),/1 шт.*4 шт.*25%/);
  assert.equal(await pace.locator('[data-chart-last]').count(),0);
  assert.ok(await weekly.locator('table').isVisible());
  if(role==='tm'){
   assert.equal(await view.getByRole('tab').count(),4);
   await tab('pace').focus();await p.keyboard.press('ArrowRight');assert.equal(await tab('risk').getAttribute('aria-selected'),'true');await p.keyboard.press('ArrowRight');assert.equal(await tab('staff').getAttribute('aria-selected'),'true');
   await view.locator('#anContrib table').waitFor();
   const contribution=view.locator('#anContrib');
   assert.equal(await contribution.getByText('Как читать долю',{exact:true}).count(),0);
   assert.equal(await contribution.locator('aside').count(),0);
   const reportWidth=await contribution.evaluate(el=>{
     const outer=el.getBoundingClientRect(), main=el.querySelector('.an4-staff-wide').getBoundingClientRect();
     return Math.abs(main.left-outer.left)<2&&Math.abs(main.right-outer.right)<2;
   });
   assert.ok(reportWidth,'The contribution card occupies the whole report area');
   if(process.env.AN_STAFF_SHOTS&&[1440,390].includes(width))await p.screenshot({path:require('node:path').join(process.env.AN_STAFF_SHOTS,'Вклад-рабочая-версия-'+width+'.png')});
   await view.locator('select[data-anc]').selectOption('sim');
   assert.ok((await view.locator('#anContrib tbody tr').count())>0);
   await tab('staff').focus();await p.keyboard.press('End');
   await view.locator('#anSim [data-an-sim]').waitFor();await view.locator('#anSim [data-an-sim]').selectOption('0');
   assert.equal(await view.locator('#anSim [data-an-sim]').inputValue(),'0');
   assert.match(await view.locator('#anSim').innerText(),/Динамика по дням доступна для всех салонов вместе/);
   await p.evaluate(()=>loadAnalytics());
   await view.locator('#anSim select').waitFor();
   assert.equal(await tab('sim').getAttribute('aria-selected'),'true');
   assert.equal(await view.locator('#anSim select').inputValue(),'0');
   await tab('sim').focus();await p.keyboard.press('Home');assert.equal(await pace.locator('select[data-anp]').inputValue(),'sim');
  }
  if(process.env.AN_SCREENSHOT&&[1440,390].includes(width))await p.screenshot({path:'/tmp/an-live-'+width+'.png'});
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(error,[]);
  console.log('PASS',width,scheme,preset,role,'scoped reports, keyboard, filters, zero and weekly figures');
  await c.close();
 }
 }finally{await b.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
