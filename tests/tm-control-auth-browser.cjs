const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
   const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+'/'))throw Error();
   const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'};
   res.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));
 }catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {}),args:['--no-sandbox']});
 try{
 for(const [width,scheme,theme] of [
  [1440,'light','classic'],[390,'dark','classic'],
  [1440,'dark','pixel'],[390,'light','pixel'],
  [1440,'light','style'],[320,'dark','style'],
  [1440,'dark','comic'],[390,'light','comic'],
 ]){
  const c=await b.newContext({viewport:{width,height:900},colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block',timezoneId:'Europe/Moscow'});
  await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="tm"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  await p.evaluate(({theme,scheme})=>{store.set(themeKey(),JSON.stringify({pre:theme,scheme,layout:true}));themeLoad();},{theme,scheme});
  assert.equal(await p.locator('html').getAttribute('data-pre'),theme);
  assert.equal(await p.locator('html').getAttribute('data-theme'),scheme);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.evaluate(()=>{
    const before=api;window.__authReadCount=0;
    api=(params,opts)=>{
      if(params.action!=='auth_log')return before(params,opts);
      window.__authReadCount++;
      return Promise.resolve({
        now:'2026-12-07T12:00:00+03:00',
        users:[
          {name:'Алексей Оговорин Тест',role:'РТТ',pin:true},
          {name:'Алёна Кленова Тест',role:'ПТТ',pin:true},
          {name:'Иван Без Входов',role:'ПТТ',pin:false}],
        rows:[
          ['2026-12-07T08:00:00+03:00','Алексей Оговорин Тест','РТТ','вход','Телефон'],
          ['2026-12-07T09:00:00+03:00','Алексей Оговорин Тест','РТТ','визит','Ноутбук'],
          ['2026-12-07T09:00:00+03:00','Иван Без Входов','ПТТ','ошибка PIN','Телефон'],
          ['2026-12-06T09:00:00+03:00','Алёна Кленова Тест','ПТТ','вход','iPhone'],
          ['2026-12-01T18:00:00+03:00','Алёна Кленова Тест','ПТТ','PIN задан','iPhone'],
          ['2026-11-18T07:00:00+03:00','Алёна Кленова Тест','ПТТ','вход','iPhone']]
      });
    };
  });
  if(width<900){await p.locator('#mnav [data-mt="__more"]').click();await p.locator('#msheet [data-mt="auth"]').click();}
  else await p.locator('#tabseg [data-tab="auth"]').click();
  const pane=p.locator('#m-auth .tma'), staff=p.locator('[data-tma-staff]'), chart=p.locator('[data-tma-chart]');
  await pane.getByRole('heading',{name:'Входы',exact:true}).waitFor();
  await chart.getByRole('button',{name:/Скопировать диаграмму как PNG:/}).waitFor();
  const spacing=await pane.evaluate(host=>{
    const rect=s=>host.querySelector(s).getBoundingClientRect();
    const [page,stats,layout,activity,table,history]=['.tma-page','.tma-stats','.tma-layout','.tma-main>.tma-card:first-child','.tma-main>.tma-card:last-child','.tma-history'].map(rect);
    const [toolbar,plot,fields,tableWrap,historyFilter,events]=['.chart-copy-actions','.tma-plot','.tma-tools','.tma-tablewrap','#tmaWho','.tma-events'].map(rect);
    const minGap=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--site-section-gap'));
    return {minGap,headerKpi:stats.top-page.bottom,kpiCards:layout.top-stats.bottom,mainCards:table.top-activity.bottom,
      historyGap:history.top>=table.bottom?history.top-table.bottom:history.left-activity.right,
      chartSpace:plot.top-toolbar.bottom,
      fieldsGap:tableWrap.top-fields.bottom,historyFieldGap:events.top-historyFilter.bottom};
  });
  assert.ok(spacing.minGap>=12);
  for(const key of ['headerKpi','kpiCards','mainCards','historyGap'])
    assert.ok(spacing[key]>=spacing.minGap-.5,theme+' '+width+' '+key+': '+JSON.stringify(spacing));
  for(const [key,value] of [['chartSpace',8],['fieldsGap',8],['historyFieldGap',8]])
    assert.ok(spacing[key]>=value-.5,theme+' '+width+' '+key+': '+JSON.stringify(spacing));
  if(process.env.AUTH_SPACING_CAPTURE&&((theme==='style'&&width===1440)||(theme==='comic'&&width===390))){
    await p.evaluate(()=>scrollTo(0,0));
    await p.screenshot({path:path.join(process.env.AUTH_SPACING_CAPTURE,'Входы-'+(width===1440?'ПК':'телефон')+'.png'),animations:'disabled',fullPage:width!==1440});
  }
  assert.equal(await pane.locator('.tma-stats dd').allTextContents().then(x=>x.join(',')),'3,2,1,1');
  assert.equal(await chart.locator('[data-tma-day]').count(),7);
  const announcement=chart.locator('[data-tma-readout]');
  assert.equal(await announcement.textContent(),'');
  assert.ok(await announcement.evaluate(el=>el.getBoundingClientRect().width<=1));
  assert.equal(await chart.locator('[data-chart-pointer]').count(),1);
  assert.equal(await chart.locator('[data-tma-day][title]').count(),0);
  assert.equal(await chart.locator('[data-tma-day="2026-12-07"]').getAttribute('data-tip'),'07.12\n1 сотрудник');
  assert.match(await chart.locator('[data-tma-day="2026-12-05"]').getAttribute('data-tip'),/05\.12\n0 сотрудников/);
  if(width>=900){
    const sample=chart.locator('[data-tma-day="2026-12-05"]');
    await sample.hover();
    await p.locator('#tip.on').waitFor();
    assert.match(await p.locator('#tip.on').textContent(),/05\.12.*0 сотрудников/);
    assert.equal(await chart.locator('.tma-day[aria-pressed=true]').getAttribute('data-tma-day'),'2026-12-07');
    assert.equal(await announcement.textContent(),'');
  }
  const day=chart.locator('[aria-pressed=true]');await day.focus();await p.keyboard.press('ArrowLeft');
  assert.equal(await p.evaluate(()=>document.activeElement.dataset.tmaDay),'2026-12-06');
  assert.equal(await chart.locator('.tma-day[aria-pressed=true]').getAttribute('data-tma-day'),'2026-12-07');
  assert.equal(await announcement.textContent(),'');
  await p.keyboard.press('Enter');
  assert.match(await announcement.textContent(),/06\.12\s*·\s*1 сотрудник/);
  await pane.locator('[data-tma-period="30"]').click();
  assert.equal(await chart.locator('[data-tma-day]').count(),30);
  assert.equal(await chart.locator('.tma-day[aria-pressed=true]').getAttribute('data-tma-day'),'2026-12-06');
  assert.equal(await chart.locator('[data-copy-chart-graphic]').count(),1);
  assert.equal(await staff.locator('tr').count(),3);
  assert.equal(await pane.locator('thead th').count(),8);
  await pane.locator('#tmaSearch').fill('алена птт');
  assert.equal(await staff.locator('tr').count(),1);assert.match(await staff.innerText(),/Алёна Кленова/);
  assert.equal(await p.evaluate(()=>document.activeElement.id),'tmaSearch');
  await pane.locator('#tmaSearch').fill('');
  await pane.locator('#tmaFilter').selectOption('fail');
  assert.equal(await staff.locator('tr').count(),1);assert.match(await staff.innerText(),/Иван Без/);
  const open=staff.locator('[data-tma-person]');await open.focus();await p.keyboard.press('Enter');
  assert.match(await pane.locator('#tmaHistoryHead').innerText(),/Иван Без/);
  assert.equal(await p.evaluate(()=>document.activeElement.id),'tmaHistoryHead');
  const log=pane.locator('[data-tma-events]');assert.equal(await log.locator('.tma-event').count(),1);assert.match(await log.innerText(),/ошибка PIN/);
  await pane.locator('#tmaWho').selectOption('');
  assert.equal(await log.locator('.tma-event').count(),6);
  assert.equal(await p.evaluate(()=>window.__authReadCount),1);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(error,[]);await c.close();
  console.log('PASS',width,scheme,theme,spacing,'TM journal, KPI, ranges, keyboard, filters, full table and event history, one authorized fetch');
 }
 }finally{await b.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
