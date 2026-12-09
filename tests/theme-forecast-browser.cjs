const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const names=['Салон Север · Проспект 12','Салон Центр · Площадь 8','Салон Восток · Улица 5'];
const date=(i)=>String(i).padStart(2,'0')+'.12.2026';
const spec=(key,label,unit,values,plan,planSrc='месяц',fact=values.reduce((a,b)=>a+(b||0),0))=>({key,label,unit,plan,planDay:plan/31,planSrc,fact,days:values.map((v,i)=>({d:date(i+1),v}))});
const salons=[
 {name:names[0],dirs:[spec('phones','Телефоны','₽',[1000,1000,1000,1000,1400],60000),spec('sim','SIM','шт',[2,2,2,2,1],90),spec('serv','Услуги','₽',[1500,1700,1800,1900,100],52000)]},
 {name:names[1],dirs:[spec('phones','Телефоны','₽',[3000,3500,3500,3000,1200],90000),spec('sim','SIM','шт',[0,null,0,null,0],80),spec('acc','Аксессуары','₽',[500,1000,900,1100,1000],28000,'на дату')]},
 {name:names[2],dirs:[spec('ins','Страховки','₽',[],12000)]}
];
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
   const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
   if(!f.startsWith(root+'/'))throw Error();
   res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');
   res.end(await fs.readFile(f));
 }catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const executablePath=process.env.CHROMIUM,browser=await chromium.launch({...(executablePath?{executablePath}:{}),args:['--no-sandbox']});
 try{
 for(const [role,width,scheme,preset] of [['tm',1440,'light','style'],['manager',390,'dark','style'],['manager',320,'light','classic'],['tm',1440,'dark','pixel'],['manager',390,'light','pixel'],['tm',1440,'dark','comic'],['manager',320,'light','comic'],['tm',1440,'dark','classic']]){
  const context=await browser.newContext({viewport:{width,height:900},hasTouch:width<600,colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:true});
  await context.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await context.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await context.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/?v=synthetic#forecast',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="'+role+'"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.waitForFunction(()=>location.hash==='#analytics-risk'&&document.querySelector('#wrap').dataset.tab==='analytics');
  await p.evaluate(({salons,preset,scheme,role,width})=>{
    store.set(themeKey(),JSON.stringify({pre:preset,scheme,layout:true}));themeLoad();
    DATA={...DATA,month:'Декабрь 2026',today:5,daysPassed:5,daysInMonth:31,lastCheck:'05.12.2026 15:10',
      salons,...(role==='manager'&&width===320?{roleTitle:'УТТ'}:{}),near:null,unmatched:['Салон Речной · Улица 4']};
    renderManager(DATA);setTab('analytics-risk');
  },{salons,preset,scheme,role,width});
  const pane=p.locator('#m-analytics'), card=pane.locator('.an-risk'), risk=card.locator('.ar-data tbody tr');
  await card.getByRole('heading',{name:'Риски месяца'}).waitFor();
  assert.equal(await p.locator('#tabseg [data-tab=forecast]').count(),0);
  assert.equal(await p.locator('#m-forecast').count(),0);
  assert.equal(await p.locator('#wrap').getAttribute('data-tab'),'analytics');
  assert.equal(await pane.locator('[data-an-tab=risk]').getAttribute('aria-selected'),'true');
  assert.equal(await pane.locator('[data-an-headline]:visible').count(),0);
  assert.match(await card.locator('.ar-head').innerText(),/Декабрь 2026[\s\S]*4-го числа[\s\S]*05\.12\.2026/);
  assert.equal(await risk.count(),8);
  assert.deepEqual(await card.locator('.ar-totals dd').allTextContents(),['3','2','3']);
  const phone1=risk.filter({hasText:names[0]}).filter({hasText:'Телефоны'});
  assert.match(await phone1.innerText(),/51,7%/);assert.match(await phone1.innerText(),/29\s*000\s*₽/);
  assert.match(await phone1.innerText(),/1\s*000\s*₽/);assert.match(await phone1.innerText(),/2\s*022,2\s*₽/);
  const actualZero=risk.filter({hasText:names[1]}).filter({hasText:'SIM'});
  assert.match(await actualZero.innerText(),/0%/);assert.match(await actualZero.innerText(),/80 шт/);
  const unknown=risk.filter({hasText:'Страховки'});
  assert.match(await unknown.innerText(),/Факт ещё не загружен/);assert.doesNotMatch(await unknown.innerText(),/0%/);
  await p.evaluate(()=>{const a=aggregate(DATA,'all'), sh=cardSheets(document.querySelector('.an-risk'))[0].rows;
    const r=sh.find(x=>x[0]==='Салон Север · Проспект 12'&&x[1]==='Телефоны');window.__riskMath=[r,fcBase(DATA.salons[0].dirs[0].days,5400,a.dim,a.today,a.passed)];
  });
  const [exp,base]=await p.evaluate(()=>window.__riskMath);
  assert.equal(exp[6],base.forecast);assert.equal(exp[10],base.pace);
  assert.equal(exp[7],60000);assert.equal(exp[9],60000-base.forecast);
  const mismatched=await p.evaluate(()=>AnalyticsMonthRisk.model({...DATA,month:'Ноябрь 2026'},aggregate(DATA,'all'),fcBase,{d:'05.12.2026'}).rows);
  assert.ok(mismatched.every(x=>x.pct===null&&x.gap===null),'No projection from a different calendar month');
  const closed=await p.evaluate(()=>AnalyticsMonthRisk.model(DATA,{...aggregate(DATA,'all'),today:0,passed:31,left:1},fcBase,{d:'31.12.2026'}));
  assert.equal(closed.left,0);assert.ok(closed.rows.every(x=>x.need===null),'No daily requirement once the month is completed');


  const fallback=risk.filter({hasText:'Аксессуары'});
  assert.match(await fallback.innerText(),/Только план на дату/);assert.doesNotMatch(await fallback.innerText(),/%/);
  const status=card.getByRole('combobox',{name:'Статус',exact:true}), shop=card.getByRole('combobox',{name:'Салон',exact:true});
  await status.focus();assert.ok(await status.evaluate(x=>x===document.activeElement&&x.getBoundingClientRect().height>=44));
  await status.selectOption('below');
  assert.equal(await risk.count(),3);assert.equal(await p.evaluate(()=>cardSheets(document.querySelector('.an-risk'))[0].rows.length),4);
  await shop.selectOption('1');assert.equal(await risk.count(),1);
  assert.match(await risk.innerText(),/Салон Центр/);
  await status.selectOption('all');await shop.selectOption('all');
  if(width<600)assert.ok(await risk.first().locator('.ar-mobile-label').first().isVisible());
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&document.querySelector('.ar-data').scrollWidth<=document.querySelector('.ar-data').clientWidth+2));
  if(width===1440&&scheme==='light'){
    const clip=await card.evaluate(x=>cardToBlob(x).then(b=>[b.type,b.size]));
    assert.equal(clip[0],'image/png');assert.ok(clip[1]>10000);
    await card.locator('.xt > .rb-more').click();const dl=p.waitForEvent('download');await card.locator('[data-x=xl]').click();assert.match((await dl).suggestedFilename(),/\.xls[x]?$/);
  }
  if(process.env.SHOTS&&preset==='style'){
    const cleanup=await p.addStyleTag({content:'html{scroll-behavior:auto!important}#m-analytics *{animation:none!important}body.isdemo::after,#mnav,#xtoast{display:none!important}#app>.top{position:static!important}'});
    if(width<600)await status.selectOption('below');
    await p.mouse.move(0,0);await p.evaluate(()=>document.activeElement?.blur());
    await pane.locator('.an4').screenshot({path:path.join(process.env.SHOTS,width===1440?'Риски-месяца-ПК.png':'Риски-месяца-телефон.png'),animations:'disabled'});
    await cleanup.evaluate(el=>el.remove());
  }
  assert.ok(await p.evaluate(()=>siteReports().some(r=>r.tab==='analytics-risk')&&!siteReports().some(r=>r.tab==='forecast')));
  if(role==='tm')assert.ok(await p.evaluate(()=>siteReports(true).some(r=>r.id==='tab:forecast'&&r.pres)));
  const tab=pane.locator('[data-an-tab=risk]');await tab.focus();await p.keyboard.press('Home');
  assert.equal(await pane.locator('[data-an-tab=pace]').getAttribute('aria-selected'),'true');
  assert.ok(await pane.locator('#anPace').isVisible());
  if(role==='tm'){await p.keyboard.press('End');assert.equal(await pane.locator('[data-an-tab=sim]').getAttribute('aria-selected'),'true');}
  else{
   await p.evaluate(()=>{DATA={...DATA,guest:{sections:['analytics']},tmData:{...DATA,canLinks:true,salons:[{name:'Чужой тестовый салон',dirs:[]}]}};
    renderManager(DATA);setTab('g_analytics');});
   assert.equal(await pane.locator('[data-an-tab=risk]').count(),0,'Guest Analytics grants no widened forecast');
   assert.equal(await pane.locator('.an-risk').count(),0);
   await p.evaluate(()=>openNotifTarget({tab:'forecast'}));await card.waitFor();
   assert.doesNotMatch(await card.innerText(),/Чужой тестовый салон/);
  }
  await p.evaluate(()=>setTab('results'));
  const shortcut=p.locator('#m-results [data-home-salon]:not([data-home-salon="all"])').first();
  if(await shortcut.isVisible()){
    const salon=await shortcut.getAttribute('data-home-salon');
    await shortcut.click();await card.waitFor();
    assert.equal(await card.getByRole('combobox',{name:'Салон',exact:true}).inputValue(),salon);
    assert.equal(await pane.locator('[data-an-tab=risk]').getAttribute('aria-selected'),'true');
  }
  await p.evaluate(()=>{location.hash='#section=forecast';});
  await p.waitForFunction(()=>location.hash==='#analytics-risk'&&document.querySelector('#m-analytics [data-an-tab=risk]').getAttribute('aria-selected')==='true');
  await p.evaluate(()=>setTab('results'));
  if(width<600){
   const b=p.locator('#mnav [data-mt="__more"]');
   await b.click();assert.equal(await p.locator('#msheet [data-mt=forecast]').count(),0);
   await p.locator('#msheet [data-mt=analytics]').click();
  }else await p.locator('#tabseg [data-tab=analytics]').click();
  await pane.waitFor();
  assert.deepEqual(error,[]);
  console.log('PASS',role,width,scheme,preset,'forecast alias, no old tab, native scope, two filters, evidence/zero, export and keyboard');
  await context.close();
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
