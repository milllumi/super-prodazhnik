const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const shops=['Салон Север','Салон Парк','Салон Центр','Салон Восток','Салон Южный','Салон Лесной','Салон Речной'];
const amounts=[[110000,40000,12000,6000,0,null,null],[55000,21000,0,8000,2000,null,'#DIV/0!'],[45000,45000,20000,12000,3000,null,null],[85000,90000,30000,5000,9000,null,null],[55000,30000,20000,0,8000,null,null],[90000,15000,0,10000,5000,null,null],[null,null,null,null,null,null,null]];
const plans=[200000,120000,145000,175000,150000,0,170000];
const forecasts=['124%','101%','96%','89%','57%','0%','#N/A'],gaps=[-28000,0,4500,11200,19000,14000,'#REF!'];
const totals=[440000,241000,82000,41000,27000,0,'#VALUE!'];
const days=Array.from({length:7},(_,i)=>'0'+(i+1)+'.12.2026');
function sheet(title){
 const pad=x=>{while(x.length<15)x.push('');return x;};
 return [
  pad(['',44000,title,...gaps]).concat('Бонусы за подключение'),
  pad(['','', 'Прогноз',...forecasts]),
  pad(['','План','Дата',...shops,'Итого','Закрытие']).concat('Дата',...shops.slice(0,2)),
  ...days.map((d,i)=>pad(['',plans[i],d,...amounts[i],'',i===1?'71%':'']).concat(d,[1,0,2,3,1,1,''][i],[0,2,1,1,0,1,''][i])),
  pad(['','', 'Итого',...totals]).concat('',8,5),
 ];
}
const clean=s=>s.replace(/\s+/gu,' ').trim();
const response={name:'Детали продаж · тест',at:'2026-12-07T18:00:00Z',grid:sheet('Телефоны')};
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
 if(!f.startsWith(root+'/'))throw Error();
 res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM}:{}),args:['--no-sandbox']});
 try{
 for(const [width,touch,preset,scheme,reduced] of [[1440,false,'style','dark',false],[390,true,'style','dark',true],[1440,false,'classic','light',true],[390,true,'pixel','light',false],[320,true,'comic','dark',true]]){
  const c=await browser.newContext({viewport:{width,height:900},hasTouch:touch,isMobile:touch,colorScheme:scheme,reducedMotion:reduced?'reduce':'no-preference',serviceWorkers:'block',acceptDownloads:true});
  await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  const clipboard=width===1440&&preset==='style';
  if(clipboard)await c.grantPermissions(['clipboard-read','clipboard-write'],{origin});
  await c.addInitScript(enabled=>{
    localStorage.setItem('ny','0');
    if(!enabled)Object.defineProperty(window,'ClipboardItem',{value:undefined,configurable:true});
    else{
      window.__copyCaptions=[];
      const original=CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText=function(text,...rest){window.__copyCaptions.push(String(text));return original.call(this,text,...rest);};
    }
  },clipboard);
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="tm"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.evaluate(([pre,scheme])=>{store.set(themeKey(),JSON.stringify({pre,scheme,layout:true}));themeLoad();},[preset,scheme]);
  await p.evaluate(response=>{const base=api;window.__detailReads=[];api=(q,o)=>{
    if(q.action==='tm_report'&&q.name==='details'){window.__detailReads.push([q.name,!!q.guest]);return Promise.resolve(response);}
    return base(q,o);
  };},response);
  await p.evaluate(()=>{setTab('reports');});
  const panel=p.locator('#m-reports'),group=panel.locator('.rp-top [data-dd-native]'),select=panel.locator('#rpKind');
  const card=panel.locator('.sd-card').first(),plot=card.locator('.cc-plot');
  await plot.locator('.cc-bar').first().waitFor({state:'attached'});
  assert.equal(await panel.locator('.rp-top>.dd').count(),0);
  assert.equal(await group.isVisible(),!touch);
  assert.equal(await select.isVisible(),touch);
  assert.match(clean(await panel.locator('.rp-meta').innerText()),/Детали продаж · тест.*обновлено/);
  assert.match(clean(await card.locator('.rp-big').innerText()),/831 000 ₽/);
  assert.equal(await card.locator('.cc-shops .rp-s').count(),7);
  const names=await card.locator('.rp-sn').allTextContents();assert.deepEqual(names,shops);
  const shop=name=>card.locator('.rp-s').filter({hasText:name});
  assert.equal(await shop('Салон Лесной').locator('.rp-sv').innerText(),'0 ₽');
  assert.equal(await shop('Салон Речной').locator('.rp-sv').innerText(),'—');
  assert.equal(await shop('Салон Лесной').locator('[data-cc-shop-day]').innerText(),'—');
  assert.match(clean(await shop('Салон Север').locator('.rp-sx').innerText()),/\+28 000.*124%/);
  assert.match(clean(await shop('Салон Южный').locator('.rp-sx').innerText()),/−19 000.*57%/);
  assert.equal(await plot.locator('.cc-bar').count(),6);
  assert.match(await plot.locator('.cc-plan-line').getAttribute('d'),/^M.* C/);
  assert.ok(await plot.locator('.cc-axis:not(.cc-x)').evaluateAll(els=>els.every(e=>e.getBBox().x>=0)),'rubles axis must not clip');
  assert.equal(await plot.locator('.cc-trend-line').count(),0);
  assert.equal(await card.locator('[data-cc-shop-date]').innerText(),'06.12');
  const positions=await card.evaluate(e=>{
    const a=e.querySelector('.cc-chart').getBoundingClientRect(),b=e.querySelector('.cc-shops').getBoundingClientRect();
    return {horizontal:b.x>=a.right,vertical:b.top>=a.bottom,wide:a.width>200};
  });
  assert.equal(positions.horizontal,!touch);assert.equal(positions.vertical,touch);assert.equal(positions.wide,true);
  const tip=card.locator('[data-cc-tooltip]');
  assert.equal(await card.locator('[data-chart-last],.sd-readout').count(),0);
  await plot.focus();await p.keyboard.press('End');
  assert.equal(await card.locator('[data-cc-shop-date]').innerText(),'06.12');
  assert.match(clean(await tip.innerText()),/07\.12.*Факт: —/);
  await p.keyboard.press('Enter');
  assert.equal(await card.locator('[data-cc-shop-date]').innerText(),'07.12');
  assert.equal(await shop('Салон Север').locator('[data-cc-shop-day]').innerText(),'—');
  await p.keyboard.press('Home');await p.keyboard.press('ArrowRight');
  assert.equal(await card.locator('[data-cc-shop-date]').innerText(),'07.12');
  await p.keyboard.press('Enter');
  assert.match(clean(await tip.innerText()),/02\.12.*Факт: 86 000 ₽.*План: 120 000 ₽.*71%/);
  assert.match(clean(await shop('Салон Север').locator('[data-cc-shop-day]').innerText()),/55 000 ₽/);
  assert.match(clean(await shop('Салон Центр').locator('[data-cc-shop-day]').innerText()),/^0 ₽$/);
  await p.keyboard.press('Escape');
  await plot.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const screen=await plot.evaluate(e=>{const b=e.querySelector('[data-cc-bar="3"]').getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2];});
  if(!touch){
    await p.mouse.move(...screen);
    assert.match(clean(await tip.innerText()),/04\.12.*Факт: 219 000 ₽.*План: 175 000 ₽/);
    assert.equal(await card.locator('[data-cc-shop-date]').innerText(),'06.12');
    assert.equal(await plot.getAttribute('data-cc-date'),'06.12','PNG date does not follow hover');
  }
  if(touch)await p.touchscreen.tap(...screen);else await p.mouse.click(...screen);
  assert.equal(await card.locator('[data-cc-shop-date]').innerText(),'04.12');
  assert.match(clean(await shop('Салон Парк').locator('[data-cc-shop-day]').innerText()),/90 000 ₽/);
  assert.match(clean(await shop('Салон Парк').locator('.rp-sv').innerText()),/241 000 ₽/);
  assert.equal(await panel.locator('.sd-card').count(),2);
  assert.equal(await panel.locator('.sd-card').nth(1).locator('.rp-s').count(),2);
  assert.equal(await panel.locator('.sd-card').nth(1).locator('.cc-plan-line').count(),0);
  assert.ok(!(await panel.innerText()).includes('#DIV/0!'));
  const detail=card.locator('[data-tg]'),tool=card.locator(':scope > .xt');
  await detail.click();assert.equal(await detail.getAttribute('aria-expanded'),'true');
  await card.locator('.rp-gridw').waitFor();
  const tabs=await card.evaluate(e=>cardSheets(e));
  assert.ok(tabs.some(t=>t.rows[0][0]==='Дата'&&t.rows[0].includes('План на день')));
  assert.ok(tabs.some(t=>t.name==='График 1'&&t.rows.length===8));
  assert.match(await card.evaluate(e=>cardText(e)),/Лидеры прогноза/);
  await detail.click();
  const graph=tool.locator(':scope > .cc-copy-slot .chart-copy-btn'),outlets=tool.locator('.sd-copy-slot .chart-copy-btn'),more=tool.locator(':scope > .rb-more');await graph.waitFor();await outlets.waitFor({state:'attached'});
  assert.equal(await card.locator('.chart-copy-btn').count(),2);
  assert.equal(await graph.innerText(),'График');assert.equal(await outlets.innerText(),'Салоны');
  assert.equal(await outlets.getAttribute('title'),'Скопировать только разбивку по салонам');
  assert.equal(await tool.locator('button:visible').count(),2);
  assert.deepEqual(await tool.locator('.rb-overflow-panel button').allTextContents(),['Салоны','Карточка','Текст','Excel']);
  assert.ok(await tool.locator('button').evaluateAll(a=>a.every(x=>x.scrollWidth<=x.clientWidth+1)));
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  if(process.env.SALES_SHOTS&&preset==='style'){
    await p.addStyleTag({content:'html{scroll-behavior:auto!important}body.isdemo::after{display:none!important}#app>.top,#mnav,#msheet,#snav{display:none!important}'});
    await p.mouse.move(0,0);await p.evaluate(()=>document.activeElement?.blur());
    await card.screenshot({path:path.join(process.env.SALES_SHOTS,width===1440?'Детали-продаж-ПК.png':'Детали-продаж-телефон.png'),animations:'disabled'});
    await panel.locator('.rp-top').screenshot({path:path.join(process.env.SALES_SHOTS,width===1440?'Отчёт-выбор-ПК.png':'Отчёт-выбор-телефон.png'),animations:'disabled'});
  }
  if(clipboard){
   const image=async button=>{
    await p.evaluate(()=>{window.__copyCaptions=[];});await button.click();
    await p.waitForFunction(()=>!document.querySelector('.chart-copy-btn[aria-busy=true]'));
    await p.getByText('Диаграмма скопирована',{exact:true}).waitFor();
    return p.evaluate(async()=>{
      const [item]=await navigator.clipboard.read(),blob=await item.getType('image/png'),bmp=await createImageBitmap(blob);
      return {width:bmp.width,height:bmp.height,size:blob.size,captions:[...window.__copyCaptions]};
    });
   };
   const daily=await image(graph);await more.click();const shopsOnly=await image(outlets);
   assert.ok(daily.width>shopsOnly.width&&daily.size>800&&shopsOnly.size>800);
   assert.ok(daily.captions.includes('Телефоны')&&daily.captions.includes('Дата: 04.12'));
   assert.ok(shopsOnly.captions.includes('Разбивка по салонам')&&shopsOnly.captions.includes('Итог месяца · за 04.12')&&!shopsOnly.captions.includes('Дата: 04.12'), JSON.stringify(shopsOnly.captions));
  }
  if(width===390&&preset==='style'){
   await more.click();const d=p.waitForEvent('download');await outlets.click();const saved=await d,b=await fs.readFile(await saved.path());
   assert.match(saved.suggestedFilename(),/^Разбивка по салонам.*png$/);
   assert.deepEqual([...b.slice(0,8)],[137,80,78,71,13,10,26,10]);assert.ok(b.length>800);
  }
  const choose=async value=>touch?select.selectOption(value):group.locator('[data-rp="'+value+'"]').click();
  await choose('sim');await p.waitForFunction(()=>RPT==='sim');assert.equal(await select.inputValue(),'sim');
  assert.equal(await group.locator('[data-rp=sim]').getAttribute('aria-pressed'),'true');
  await choose('details');await card.waitFor();assert.equal(await select.inputValue(),'details');
  if(width===1440&&preset==='style'){
    await p.evaluate(rows=>{_lp.xlsx=Promise.resolve();window.XLSX={read:()=>({SheetNames:['Детали'],Sheets:{Детали:{}}}),utils:{sheet_to_json:()=>rows}};},sheet('Телефоны · загружено'));
    await panel.locator('#rpFile').setInputFiles({name:'Демо.csv',mimeType:'text/csv',buffer:Buffer.from('x')});
    await panel.locator('h2',{hasText:'Телефоны · загружено'}).waitFor();
    assert.match(await panel.locator('.rp-meta').innerText(),/Демо.csv · Детали/);
    await panel.locator('#rpUpX').click();
    await panel.locator('h2',{hasText:/^Телефоны$/}).waitFor();assert.ok(await p.evaluate(()=>window.__detailReads.every(x=>x[1]===false)));
  }
  assert.deepEqual(error,[]);
  console.log('PASS',width,preset,scheme,'responsive selector, plan/fact/day, complete outlets/badges, Excel/text/PNG'+(width===1440&&preset==='style'?', upload/reset':''));
  await c.close();
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
