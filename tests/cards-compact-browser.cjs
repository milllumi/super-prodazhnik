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
 for(const [width,scheme,preset] of [[1440,'light','classic'],[390,'dark','style'],[320,'light','comic']]){
  const c=await b.newContext({viewport:{width,height:900},colorScheme:scheme,reducedMotion:'no-preference',serviceWorkers:'block'});
  await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="tm"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.locator('#btnTheme').click();await p.locator('#themePanel [data-pre="'+preset+'"]').click();await p.locator('#thX').click();
  await p.evaluate(()=>{
    const before=api;window.__cardReads=[];
    const salons=['Долина','Баланс','Астра','Бриз','Кварц','Факел','Ритм'];
    window.__daily={kind:'day',title:'Тестовая карточка с очень длинным названием направления',dir:'Детали продаж',salons,pct:false,
      days:['01.12.2026','02.12.2026','03.12.2026'],plan:[2,4,8],v:[[1,null,7,5,null,-1,0],[1,null,2,4,null,-2,0],[2,null,2,2,null,-3,0]],tot:[4,null,11,11,null,-6,0],sums:[{label:'Проверка',vals:[10,null,30,31,20,60,55]}]};
    window.__emp={kind:'emp',title:'По сотрудникам',total:11,rows:[
      {name:'Алена Ноль',days:2,n:0},{name:'Лев Нет',days:4,n:null},{name:'Юрий Первый',days:5,n:7},{name:'Яна Второй',days:2,n:7},{name:'Даня Возврат',days:3,n:-3}]};
    api=async(params,opts)=>{
      if(params.action!=='cards_get')return before(params,opts);
      window.__cardReads.push([params.own,params.by]);
      return {cards:params.by==='emp'?[window.__emp,{...window.__emp,title:'Ещё один отчёт'}]:[window.__daily],salons,by:params.by};
    };
  });
  if(width<900){await p.locator('#mnav [data-mt="__more"]').click();await p.locator('#msheet [data-mt="cards"]').click();}
  else await p.locator('#tabseg [data-tab="cards"]').click();
  const panel=p.locator('#m-cards'), day=panel.locator('.rp-dir').first();
  await day.getByRole('heading',{name:/Тестовая карточка/}).waitFor();
  await day.locator('.xt .chart-copy-btn').waitFor();
  const stats=async()=>day.evaluate(card=>{
    const rect=card.getBoundingClientRect();
    const svg=card.querySelector('.cc-plot'),plot=svg.getBoundingClientRect();
    const host=svg.closest('.cc-chart'),shops=card.querySelector('.cc-shops');
    const paired=host&&shops&&Math.abs(shops.getBoundingClientRect().top-host.getBoundingClientRect().top)<8;
    const base=Math.round(plot.width)<420?218:240;
    const expectedPlot=paired?Math.max(base,Math.min(470,Math.round(shops.getBoundingClientRect().height-(host.querySelector('.cc-legend')?.offsetHeight||0)-13))):base;
    const all=[...card.querySelectorAll('.xt button,.rp-tg,.cc-readout select')];
    const visible=all.filter(x=>x.getClientRects().length&&getComputedStyle(x).visibility!=='hidden').map(x=>x.getBoundingClientRect());
    return {w:rect.width,h:rect.height,plot:plot.height,expectedPlot,buttons:all.length,visible:visible.length,
      contained:visible.every(x=>x.left>=rect.left-1&&x.right<=rect.right+1&&x.top>=rect.top-1&&x.bottom<=rect.bottom+1),
      tap:visible.every(x=>x.height>=44&&x.width>=44)};
  });
  const title=day.locator('h2');
  const before=await stats();
  assert.ok(before.contained&&before.buttons>=5&&before.visible>=2,JSON.stringify(before));
  if(width<680)assert.ok(before.tap,JSON.stringify(before));
  // Overflow actions deliberately live in a popover, not in the card's layout.
  // Verify every visible action there separately, including viewport and touch bounds.
  const more=day.locator('.xt .rb-more:not([hidden])');
  assert.equal(await more.count(),1);
  const menu=day.locator('.xt .rb-overflow-panel');
  assert.equal(await menu.isVisible(),false);
  await more.click();
  await menu.waitFor({state:'visible'});
  assert.equal(await more.getAttribute('aria-expanded'),'true');
  const menuGeometry=await menu.evaluate(el=>{
    const r=el.getBoundingClientRect(),v=window.visualViewport;
    const items=[...el.querySelectorAll('button')].filter(x=>x.getClientRects().length&&getComputedStyle(x).visibility!=='hidden');
    const boxes=items.map(x=>x.getBoundingClientRect());
    return {count:boxes.length,actions:items.map(x=>x.dataset.x||x.textContent.trim()),
      viewport:r.left>=(v?.offsetLeft||0)-1&&r.top>=(v?.offsetTop||0)-1&&r.right<=(v?.offsetLeft||0)+(v?.width||innerWidth)+1&&r.bottom<=(v?.offsetTop||0)+(v?.height||innerHeight)+1,
      contained:boxes.every(x=>x.left>=r.left-1&&x.right<=r.right+1),
      tap:boxes.every(x=>x.height>=44&&x.width>=44)};
  });
  assert.ok(menuGeometry.count>=2&&menuGeometry.viewport&&menuGeometry.contained,JSON.stringify(menuGeometry));
  if(width<680)assert.ok(menuGeometry.tap,JSON.stringify(menuGeometry));
  assert.ok(menuGeometry.actions.includes('img')&&menuGeometry.actions.includes('txt'),JSON.stringify(menuGeometry));
  await p.keyboard.press('Escape');
  await menu.waitFor({state:'hidden'});
  assert.equal(await more.getAttribute('aria-expanded'),'false');
  assert.equal((await stats()).h,before.h,'opening the popover must not change card height');
  const spacing=await panel.evaluate(e=>[parseFloat(getComputedStyle(e).rowGap),parseFloat(getComputedStyle(e).getPropertyValue('--site-section-gap'))]);
  assert.equal(spacing[0],Number.isFinite(spacing[1])?spacing[1]:(width<680?12:14));
  assert.ok(await title.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  // Functional passport requires direct selection, not a second select control.
  assert.equal(await day.locator('.cc-readout select').count(),0,'approved chart uses direct selection');
  assert.ok(await day.locator('.cc-plot').isVisible());
  await p.evaluate(()=>{document.querySelector('link[href^="cards-compact.css"]').disabled=true;});
  await p.waitForTimeout(150);
  const old=await stats();
  assert.ok(Math.abs(before.plot-before.expectedPlot)<=1,JSON.stringify(before));
  assert.ok(Math.abs(old.plot-old.expectedPlot)<=1,JSON.stringify(old));
  assert.ok(before.h<old.h,JSON.stringify({before,old}));
  await p.evaluate(()=>{document.querySelector('link[href^="cards-compact.css"]').disabled=false;});
  assert.equal(await day.locator('[data-tg]').count(),0);
  assert.equal(await day.locator('[data-card-export-data]').isVisible(),false);
  const exportGrid=await day.evaluate(el=>{
    const host=el.querySelector('[data-card-export-data]'),marker=host?.querySelector('[data-rp-lazy-grid]');
    const table=marker?rpLazyTemplate(marker).content.querySelector('table'):null;
    return {live:host?.querySelectorAll('table').length,rows:table?.tBodies[0]?.rows.length||0,
      exported:!!table&&cardSheets(el).some(s=>JSON.stringify(s.rows)===JSON.stringify(tableGrid(table)))};
  });
  assert.ok((await day.evaluate(el=>cardSheets(el)[0].rows)).length>1,'lazy export retains rows');
  assert.equal(exportGrid.live,0);
  assert.ok(exportGrid.rows>0&&exportGrid.exported,JSON.stringify(exportGrid));
  assert.equal(await day.locator('.xt [data-x="img"]').count(),1);
  assert.equal(await day.locator('.xt [data-x="txt"]').count(),1);
  assert.equal(await day.locator('.xt [data-x="xl"]').count(),1);
  await panel.locator('[data-cpg="emp"]').click();
  const employee=panel.locator('.rp-emp');
  await employee.nth(1).waitFor();
  const [emp1,emp2]=await Promise.all([employee.first().boundingBox(),employee.nth(1).boundingBox()]);
  if(width>=1330){assert.ok(emp2.x>emp1.x+emp1.width&&Math.abs(emp1.y-emp2.y)<3,JSON.stringify({emp1,emp2}));}
  else {assert.ok(emp2.y>emp1.y+emp1.height&&Math.abs(emp1.x-emp2.x)<3);}
  assert.equal(await employee.first().locator('.rp-et thead th').count(),4);
  assert.equal(await employee.first().locator('.xt [data-x="img"]').count(),1);
  assert.equal(await employee.first().locator('.xt [data-x="xl"]').count(),1);
  await p.evaluate(async()=>{
    const apiBefore=api;
    api=(params,opts)=>params.action==='cards_get'?Promise.resolve({cards:[],salons:[],by:params.by}):apiBefore(params,opts);
    await cardsLoad(document.getElementById('m-cards'),true);
  });
  const blank=panel.locator('.empty');
  await blank.waitFor();
  const empty=await blank.evaluate(e=>({h:e.getBoundingClientRect().height,p:parseFloat(getComputedStyle(e).paddingBlockStart)}));
  assert.ok(empty.h<130&&empty.p<=10,JSON.stringify(empty));
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(error,[]);await c.close();
  console.log('PASS',width,scheme,preset,'compact card wrappers, approved plot height, employee grids, mobile touch, empty state and all export controls');
 }
 }finally{await b.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
