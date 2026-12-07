const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'candidate'));
const clean=s=>s.replace(/\s+/gu,' ').trim();
const cases=[
 {width:1440,theme:'classic',scheme:'light',renewed:false},
 {width:1024,theme:'style',scheme:'dark',renewed:true},
 {width:390,theme:'pixel',scheme:'light',renewed:true,touch:true},
 {width:320,theme:'comic',scheme:'dark',renewed:false,touch:true}
];
const shops=Array.from({length:12},(_,i)=>'Салон '+String(i+1).padStart(2,'0'));
const days=['01.12.2026','02.12.2026','03.12.2026'];
const values=[
 [100,120,125,150,155,185,190,195,225,230,240,260],
 [0,null,null,null,null,null,null,null,null,null,null,null],
 Array(12).fill(null)
];
const forecast=shops.map(()=> '105%');
const grid=[
 ['', '4', 'Телефоны', ...shops.map(()=> '1500')],
 ['', '12', 'Прогноз', ...forecast],
 ['', 'План', 'Дата', ...shops, 'Итого', 'Закрытие'],
 ...days.map((d,i)=>['',String(i===1?0:1000),d,...values[i].map(v=>v==null?'':String(v)),'','']),
 ['', '2000', 'Итого',...values[0].map(String)]
];
const simGrid=[
 ['Дата',...days,'Итого'],
 ['Сим 1С', '5','0','','5'],
 ['План Сим 1С', '8','10','18','36'],
 ['Конверсия', '10%','2%','','6%'],
 ['Плановая конверсия', '10%','15%','12%','']
];
const salonResponse={by:'salons',salons:shops,cards:[
 {title:'Ежедневные продажи устройств с проверкой читаемости длинного названия',dir:'Телефоны',kind:'days',salons:shops,pct:false,days,plan:[1200,0,1800],v:values,tot:values[0],sums:[{label:'Прогноз',vals:shops.map(()=>105)}]},
 {title:'Конверсия по салонам',dir:'СИМ',kind:'days',salons:shops.slice(0,2),pct:true,days,plan:[],v:[[4,5],[0,2],[null,null]],tot:[2,3],sums:[]}
]};
const empResponse={by:'emp',salons:shops,cards:[
 {title:'Продажи по сотрудникам',dir:'Телефоны',kind:'emp',rows:[{name:'Длинная фамилия сотрудника Тестов',days:4,n:12},{name:'Тест К.',days:0,n:0}],total:12}
]};
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
  const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
  if(!f.startsWith(root+'/'))throw Error();
  res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));
 }catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {}),args:['--no-sandbox']});
 try{
 for(const spec of cases){
  const {width,theme,scheme,touch=false,renewed}=spec, ctx=await browser.newContext({viewport:{width,height:820},hasTouch:touch,isMobile:touch,colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block'});
  await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await ctx.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>errors.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="tm"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.locator('#btnTheme').click();await p.locator('#themePanel [data-pre="'+theme+'"]').click();await p.locator('#themeLayout').setChecked(renewed);await p.locator('#thX').click();
  await p.evaluate(({grid,simGrid,salonResponse,empResponse})=>{
   const live=api;
   api=(q,o)=>{
    if(q.action==='tm_report'&&q.name==='details') return Promise.resolve({name:'Детали продаж',grid,at:0});
    if(q.action==='tm_report'&&q.name==='sim') return Promise.resolve({name:'Детализация СИМ',grid:simGrid,at:0});
    if(q.action==='cards_get') return Promise.resolve(q.by==='emp'?empResponse:salonResponse);
    return live(q,o);
   };
   const probe=document.createElement('section');probe.className='card rp-dir';probe.id='outside-density-probe';probe.hidden=true;
   document.querySelector('#workMain').append(probe);
  },{grid,simGrid,salonResponse,empResponse});
  const go=async key=>{
   if(width>=1024) await p.locator('#tabnav [data-tab="'+key+'"]').click();
   else {
    const directly=p.locator('#mnav [data-mt="'+key+'"]');
    if(await directly.count())await directly.tap();
    else {await p.locator('#mnav [data-mt="__more"]').tap();await p.locator('#msheet [data-mt="'+key+'"]').tap();}
   }
   await p.waitForFunction(k=>WRAP.dataset.tab===k,key);
  };
  const measure=el=>el.evaluate(async n=>{
   const sheet=[...document.querySelectorAll('link[rel="stylesheet"]')].find(l=>l.href.includes('/report-density.css'));
   if(!sheet)throw new Error('Missing report-density.css asset');
   const px=(s,k)=>parseFloat(s[k])||0;
   const props=e=>{const style=getComputedStyle(e);return {p:px(style,'paddingTop')+px(style,'paddingBottom'),row:px(style,'rowGap'),font:px(style,'fontSize'),overflow:style.overflowX,pad:style.getPropertyValue('--rp-pad').trim()};};
   const read=()=>({card:props(n),outside:props(document.querySelector('#outside-density-probe'))});
   const flush=()=>new Promise(r=>requestAnimationFrame(r));
   const styleWhen=async expected=>{
    for(let i=0;i<30;i++){const fresh=read();if(fresh.card.pad===expected)return fresh;await flush();}
    throw new Error('Density stylesheet did not settle to '+expected);
   };
   const compact=n.closest('#m-cards')&&document.querySelector('link[href^="cards-compact.css"]');
   const styled=read(), prev=sheet.media, prevCompact=compact?.media;
   sheet.media='not all';sheet.sheet.disabled=true;
   if(compact){compact.media='not all';compact.sheet.disabled=true;}
   let original;
   try{original=await styleWhen(styled.outside.pad);}
   finally{sheet.media=prev;sheet.sheet.disabled=false;
     if(compact){compact.media=prevCompact;compact.sheet.disabled=false;}
     await styleWhen(styled.card.pad);}

   return {styled,original};
  });
  const tolerable=async (card,key,metric=false)=>{
   const m=await measure(card);
   assert.ok(metric?m.styled.card.p<=Math.min(m.original.card.p,16):m.styled.card.p<m.original.card.p, key+' should have less vertical padding than the baseline: '+JSON.stringify(m));
   assert.deepEqual(m.styled.outside,m.original.outside,'Report density leaked outside the two sections');
  };
  const checkNoMainOverflow=async()=>{assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),'whole page horizontally scrolled');};
  const checkChart=async card=>{
   const chart=card.locator('svg.rp-svg').first(), hit=card.locator('svg .rp-hit').first();
   await chart.waitFor();
   const chartBox=await chart.boundingBox(), cardBox=await card.boundingBox();
   assert.ok(chartBox.width>Math.min(190,width*.60)&&chartBox.height>=72,'plot was too small: '+JSON.stringify(chartBox));
   assert.ok(chartBox.x>=cardBox.x-1&&chartBox.x+chartBox.width<=cardBox.x+cardBox.width+1,'plot clipped outside the card');
   if(await card.locator('[data-cc-select]').count()){
    assert.equal(await card.locator('[data-cc-select]').inputValue(),'1');
    assert.match(clean(await card.locator('[data-chart-last]').innerText()),/Факт 0.*План 0/);
    await card.locator('[data-cc-select]').selectOption('0');
    assert.match(clean(await card.locator('[data-cc-status]').textContent()),/01\.12.*Факт/);
    await card.locator('[data-cc-select]').selectOption('1');
    return;
   }
   assert.match(clean(await card.locator('[data-chart-last]').innerText()),/02\.12.*План 0.*Факт 0/);
   assert.match(await chart.locator('.chart-plan-curve').first().getAttribute('d'),/^M.* C/);
   await chart.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const hitBox=await hit.boundingBox(), x=hitBox.x+hitBox.width/2,y=hitBox.y+hitBox.height/2;
   if(touch){
    await p.locator('#tip').evaluate(el=>{el.textContent='';});
    await p.touchscreen.tap(x,y);
    await p.locator('#tip.on').waitFor();
    assert.match(clean(await p.locator('#tip.on').textContent()),/01\.12.*Факт/);
   }else{
    await p.mouse.move(x+1,y+1);await p.mouse.move(x,y);
    const tip=p.locator('#tip.on');
    await tip.waitFor();assert.match(clean(await tip.innerText()),/01\.12.*Факт/);
   }
  };
  const checkDetail=async card=>{
   const control=card.locator('[data-tg]').first();
   const content=control.locator('xpath=following-sibling::*[1]');
   assert.equal(await content.isVisible(),false);
   assert.equal(await control.getAttribute('aria-expanded'),'false');
   if(touch)assert.ok((await control.boundingBox()).height>=43,'touch disclosure must retain its target');
   if(touch)await control.tap();else{await control.focus();await p.keyboard.press('Enter');}
   await content.waitFor();
   const table=content.locator('table').first(), shell=table.locator('..');
   assert.equal(await control.getAttribute('aria-expanded'),'true');
   assert.equal(await shell.getAttribute('role'),'region');
   assert.equal(await shell.getAttribute('tabindex'),'0');
   assert.match(await shell.getAttribute('aria-label'),/^Таблица/);
   assert.equal(await table.locator('tbody tr').count(),3);
   assert.ok(await table.locator('thead th').count()>=shops.length);
   await checkNoMainOverflow();
   if(width<=390){
    const sc=await shell.evaluate(e=>{e.scrollLeft=e.scrollWidth;return {w:e.clientWidth,scroll:e.scrollWidth,left:e.scrollLeft,ox:getComputedStyle(e).overflowX};});
    assert.ok(sc.scroll>sc.w&&sc.left>0&&['auto','scroll'].includes(sc.ox),'wide table should scroll inside the card: '+JSON.stringify(sc));
   }
   if(touch)await control.tap();else await p.keyboard.press('Enter');
   assert.equal(await content.isVisible(),false);
   assert.equal(await control.getAttribute('aria-expanded'),'false');
  };
  await go('reports');
  const reports=p.locator('#m-reports'), mainReport=reports.locator('.rp-dir').first();
  await mainReport.waitFor();assert.match(await mainReport.locator('h2').innerText(),/Телефоны/);
  await tolerable(mainReport,'Отчёты: детализация');
  if(process.env.DENSITY_SHOTS)await p.screenshot({path:path.join(process.env.DENSITY_SHOTS,'density-reports-'+width+'.png')});
  await checkChart(mainReport);await checkDetail(mainReport);
  assert.match(clean(await mainReport.locator('.chart-last-date').first().textContent()),/^Дата · 02\.12/);
  assert.doesNotMatch(await reports.innerText(),/Последний день с фактом/);
  assert.equal(await mainReport.evaluate(el=>Number.parseFloat(getComputedStyle(el).paddingTop)), width<=680?9:10);
  assert.ok(await mainReport.locator('.chart-copy-btn').count()>0);
  const exports=mainReport.locator('.xt button');
  await exports.first().waitFor();
  assert.ok(await exports.count()>=2);
  assert.ok((await exports.first().getAttribute('title'))||(await exports.first().getAttribute('aria-label')));
  const sim=reports.locator('[data-rp=sim]');
  if(await sim.isVisible())await sim.click();
  else{
   await reports.locator('.rp-top .dd-b').click();
   await reports.locator('.rp-top .dd-o').filter({hasText:'Детализация СИМ'}).click();
  }
  await reports.locator('.rp-mc').first().waitFor();
  await tolerable(reports.locator('.rp-mc').first(),'Отчёты: ряды',true);
  await checkNoMainOverflow();
  await go('cards');
  const cards=p.locator('#m-cards'), daily=cards.locator('.rp-dir').first();
  await daily.waitFor();
  assert.equal(await cards.locator('.rp-dir').count(),2);
  await tolerable(daily,'Карточки: салоны');
  if(process.env.DENSITY_SHOTS)await p.screenshot({path:path.join(process.env.DENSITY_SHOTS,'density-cards-'+width+'.png')});
  await checkChart(daily);
  assert.doesNotMatch(await cards.innerText(),/Последний день с фактом/);assert.equal(await daily.locator('[data-tg]').count(),0);
  assert.equal(await daily.locator('[data-card-export-data]').isVisible(),false);
  const changeCardMode=async (id,label)=>{
   const tab=cards.locator('[data-cpg='+id+']');
   if(await tab.isVisible())await tab.click();
   else {
    await cards.locator('.dd-b').click();
    await cards.locator('.dd-o').filter({hasText:label}).click();
   }
  };
  await changeCardMode('emp','Сотрудники');
  const staff=cards.locator('.rp-emp');
  await staff.waitFor();
  assert.equal(await cards.locator('[data-cpg=emp]').getAttribute('aria-pressed'),'true');
  await tolerable(staff,'Карточки: сотрудники');
  assert.match(clean(await staff.locator('tbody').innerText()),/Длинная фамилия сотрудника Тестов 4 12 3/);
  await changeCardMode('salons','Салоны');
  await daily.waitFor();
  assert.equal(await cards.locator('[data-cpg=salons]').getAttribute('aria-pressed'),'true');
  await checkNoMainOverflow();
  assert.deepEqual(errors,[]);
  console.log('PASS',width,theme,scheme,'reports/card density, chart, table, filters and scoped styles');
  await ctx.close();
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
