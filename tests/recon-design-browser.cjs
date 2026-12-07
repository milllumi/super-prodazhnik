const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'), families=['classic','pixel','style','comic'];
const raw=[42,48,61,52,55,0,50,43,20,47,51,60,55,45,33,48,51,49,62,47,59,48,55,32,49,58,47,62,50,54,60];
const make=(length)=>{const days=Array.from({length},(_,i)=>String(i+1).padStart(2,'0')+'.12.2026');
 const series=(offset=0)=>({traffic:raw.slice(0,length).map((v,i)=>i===length-1?0:i===2?null:(v+offset)*8),sim1c:raw.slice(0,length).map((v,i)=>i===length-1?0:Math.round((v+offset)*.74)),plan:raw.slice(0,length).map((_,i)=>26+i%5||null),planConv:5.7,active:raw.slice(0,length).map((v,i)=>i===length-1?0:Math.round(v*.54)),inactive:raw.slice(0,length).map(v=>Math.round(v*.15))});
 const x=series();x.traffic[length-1]=0;x.plan[length-1]=32;x.sim1c[4]=0;
 return {days,updated:'2026-12-07T10:17:00Z',opStale:false,options:[{key:'all',label:'Все салоны направления',series:x},{key:'primary-1',label:'Учебный салон А',series:x},{key:'near-1',label:'Учебный салон Б',near:true,nearTo:'Учебный салон А',series:series(3)}]};};
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
  const pathname=new URL(req.url,'http://127.0.0.1').pathname,p=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));if(!p.startsWith(root+'/'))throw Error();
  res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(p)]||'application/octet-stream');res.end(await fs.readFile(p));
 }catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{}),args:['--no-sandbox']});
 try{
 for(const [w,route,mode] of [[1440,'reports','dark'],[320,'recon','light']].filter(([w])=>!process.env.WIDTH||Number(process.env.WIDTH)===w)){
  const c=await browser.newContext({viewport:{width:w,height:w===1440?1310:1060},colorScheme:mode,reducedMotion:'reduce',serviceWorkers:'block'});await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.grantPermissions(['clipboard-write','clipboard-read']);await c.addInitScript(()=>{
   localStorage.setItem('ny','0');window.pngWords=[];const fill=CanvasRenderingContext2D.prototype.fillText;
   CanvasRenderingContext2D.prototype.fillText=function(text,...args){pngWords.push(String(text));return fill.call(this,text,...args);};
  });
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="'+(route==='reports'?'tm':'manager')+'"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.locator('#siteBoot .sl-screen').waitFor({state:'hidden'});
  await p.evaluate(([r,fixture])=>{const original=api;window.reconFixture=fixture;window.reconReads=0;api=(req,opts)=>{
   if(req.action==='recon_get'){reconReads++;return Promise.resolve(reconFixture);}
   return original(req,opts);
  };store.del('rp:recon');if(r==='reports')RPT='recon';setTab(r);},[route,make(6)]);
  const host=p.locator('#m-'+route), main=host.locator('.rc-panel').first(), operator=host.locator('.rc-panel').nth(1), filter=host.locator('[data-rc-select]'), plot=main.locator('.rc-plot'), svg=plot.locator('svg.rc-big');
  await filter.waitFor().catch(async e=>{console.error(await p.evaluate(()=>[document.querySelector('#wrap').dataset.tab,document.querySelector('#m-reports').innerText,reconReads,document.querySelector('#m-recon').innerText]),error);throw e;});await host.getByRole('heading',{name:'Сопоставления 1С и рег.'}).waitFor();
  assert.equal(await p.evaluate(()=>reconReads),1);assert.equal(await host.locator('.rc-plot svg.rc-big').count(),2);
  assert.match(await main.locator('.rc-kp').innerText(),/Сим 1С[\s\S]*Трафик[\s\S]*к плану[\s\S]*Конверсия/);
  assert.match(await main.locator('.chart-last').innerText(),/06\.12[\s\S]*План 32 шт[\s\S]*Факт 0 шт[\s\S]*Факт 0 чел\.[\s\S]*Факт —/);
  assert.match(await operator.locator('.rp-big small').innerText(),/регистраций за месяц/);
  assert.equal(await filter.locator('optgroup').count(),2);assert.equal(await filter.locator('option').count(),3);
  assert.ok(await filter.locator('optgroup').last().getAttribute('label').then(x=>x.startsWith('Смежные')));
  assert.equal(await host.locator('.rc-alert .rc-al').count(),1,'alert excludes neighboring outlet and total');
  const cover=async()=>{
   return p.evaluate(()=>{const x=document.querySelector('.pane:not([hidden]) .recon-view'),h=x.querySelector('.rc-head').getBoundingClientRect(),q=x.querySelector('.rc-plot'),g=q.querySelector('svg.rc-big'),b=x.querySelector('.rc-kp>div');
   return {pageWidth:document.documentElement.scrollWidth,inner:innerWidth,top:h.top,topBar:document.querySelector('.top').getBoundingClientRect().bottom,width:q.clientWidth,svg:g.viewBox.baseVal.width,first:g.querySelector('line').x1.baseVal.value,gridEnd:g.querySelector('line').x2.baseVal.value,cardR:getComputedStyle(b).borderRadius,cardH:b.getBoundingClientRect().height};
   });
  };
  for(const pre of families){
   for(const scheme of ['light','dark']){
    await p.evaluate(([pre,scheme])=>{store.set(themeKey(),JSON.stringify({pre,scheme,layout:true}));themeLoad();document.documentElement.dataset.ny='1';nyGarland();},[pre,scheme]);
    const v=await cover();
    assert.equal(await p.locator('html').getAttribute('data-pre'),pre);
    assert.ok(v.pageWidth<=v.inner+1,JSON.stringify(v));
    assert.ok(v.top>=v.topBar+23,JSON.stringify(v));
    assert.ok(Math.abs(v.svg-v.width)<=1,JSON.stringify(v));
    assert.ok(v.first<=49&&v.svg-v.gridEnd<=50);
    assert.ok(parseFloat(v.cardR)<=14&&v.cardH<134,JSON.stringify(v));
    console.log('PASS',w,route,pre,scheme,'above-fold heading, compact KPI, no global overflow, correct SVG width');
   }
  }
  await p.evaluate((scheme)=>{store.set(themeKey(),JSON.stringify({pre:'classic',scheme,layout:true}));themeLoad();document.documentElement.dataset.ny='1';nyGarland();},mode);
  await filter.focus();await filter.selectOption('near-1');await p.waitForFunction(()=>document.activeElement?.matches('[data-rc-select]')&&document.activeElement.value==='near-1');
  assert.match(await main.locator('.eyebrow').innerText(),/Учебный салон Б/i);
  assert.match(await host.locator('.rc-near-tip').innerText(),/Рядом: Учебный салон А/);
  assert.equal(await host.locator('.rc-alert .rc-al').count(),1,'alert still network-wide');
  await filter.selectOption('all');
  if(process.env.SHOTS){
   const style=await p.addStyleTag({content:'body.isdemo::after{display:none!important}.demo-banner{visibility:hidden!important}'+(w===320?'#mnav,.top,.tgbar{visibility:hidden!important}':'')});
   const names=w===1440?['Сопоставления-ПК.png','Сопоставления-ПК-оператор.png']:['Сопоставления-телефон.png'];
   for(const [i,name] of names.entries()){
    if(w===1440&&i===0){
     await main.locator('[data-tg]').click();await operator.locator('[data-tg]').click();
     await p.evaluate(()=>scrollTo(0,0)); await p.screenshot({path:path.join(process.env.SHOTS,name)});
    }else if(i===1)await operator.screenshot({path:path.join(process.env.SHOTS,name)});
    else{
     await main.locator('[data-tg]').click();await operator.locator('[data-tg]').click();
     await p.mouse.move(0,0);
     await host.locator('.recon-view').screenshot({path:path.join(process.env.SHOTS,name)});
    }
   }
   await main.locator('[data-tg]').click();await operator.locator('[data-tg]').click();
   await style.evaluate(el=>el.remove());
  }
  const toggle=main.locator('[data-tg]');assert.equal(await toggle.getAttribute('aria-expanded'),'true');await toggle.click();
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');await toggle.click();
  assert.equal(await main.locator('table.rc-t tbody tr').count(),6);
  const control=plot.getByRole('button',{name:/Скопировать диаграмму как PNG/});
  await control.waitFor();
  const whole=main.getByRole('button',{name:/Копировать карточку целиком/});await whole.waitFor();
  await main.getByRole('button',{name:/Скачать таблицу в Excel/}).waitFor();
  const sheets=await main.evaluate(el=>cardSheets(el));
  assert.equal(sheets.length,2);
  assert.deepEqual(sheets[0].rows[0],['Дата','Сим 1с','План','Трафик','План траф.','Конв.','План конв.']);
  assert.deepEqual(sheets[0].rows.at(-1),['06.12',0,32,0,561,'','5,7%']);
  assert.deepEqual(sheets[1].rows.at(-1),['06.12',0,0,'—']);
  await control.click();await p.getByText('Диаграмма скопирована',{exact:true}).waitFor();
  assert.ok(await p.evaluate(()=>pngWords.some(t=>t.includes('06.12'))&&pngWords.some(t=>/Факт: 0 чел\./.test(t))));
  const getPng=()=>p.evaluate(async()=>{
    const [item]=await navigator.clipboard.read(),blob=await item.getType('image/png'),img=await createImageBitmap(blob);return {w:img.width,h:img.height,size:blob.size};
  });
  const chartImg=await getPng();assert.ok(chartImg.size>1000);
  await whole.click();
  await p.waitForFunction(()=>!document.querySelector('.pane:not([hidden]) .rc-panel [data-x=img].busy'));
  const cardImg=await getPng();assert.ok(cardImg.h>chartImg.h,'whole card export retains more than the graph');
  await p.evaluate(([route,d])=>{reconFixture=d;store.del('rp:recon');reconLoad(document.querySelector(route==='recon'?'#m-recon':'#rpBody'),true);},[route,make(31)]);
  await p.waitForFunction(()=>document.querySelector('.pane:not([hidden]) .rc-plot svg.rc-big')?.querySelectorAll('[data-tip]').length===31);
  assert.match(await svg.locator('.rp-ax').last().textContent(),/31\.12/);
  if(w===320)assert.equal(await plot.getAttribute('tabindex'),'0');
  else{
   await p.setViewportSize({width:1200,height:1024});
   await p.waitForFunction(()=>{const q=document.querySelector('.pane:not([hidden]) .rc-plot');return Math.abs(q.clientWidth-q.querySelector('svg.rc-big').viewBox.baseVal.width)<=1;});
  }
  await p.evaluate(()=>{const saved=DATA;window.restoreReconRole=()=>{DATA=saved;decorate();};DATA={...DATA,role:'seller'};decorate();});
  assert.equal(await main.locator('[data-x=xl]').count(),0,'role gate on Excel remains in effect');
  await p.evaluate(()=>restoreReconRole());assert.equal(await main.locator('[data-x=xl]').count(),1);
  assert.deepEqual(error,[]);
  console.log('PASS',w,route,'synthetic totals, zero vs no observation, grouped nearby, filter focus, chart/card actual PNG, workbook sheets, Excel permission and 31-day resizing');
  await c.close();
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1);});
