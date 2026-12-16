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
    const plot=card.querySelector('.cc-plot').getBoundingClientRect();
    const controls=Array.from(card.querySelectorAll('.xt button,.rp-tg,.cc-readout select'));
    const buttons=controls.filter(x=>x.getClientRects().length&&getComputedStyle(x).visibility==='visible').map(x=>({cls:x.className,key:x.dataset.x||'',r:x.getBoundingClientRect()}));
    return {w:rect.width,h:rect.height,plot:plot.height,buttons:controls.length,visible:buttons.length,geometry:buttons.map(x=>({cls:x.cls,key:x.key,left:x.r.left,right:x.r.right,height:x.r.height})),contained:buttons.every(x=>x.r.left>=rect.left-1&&x.r.right<=rect.right+1),tap:buttons.every(x=>x.r.height>=44)};
  });
  const title=day.locator('h2');
  const settle=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))));
  await settle();
  const before=await stats();
  assert.ok(before.contained&&before.buttons>=5,JSON.stringify(before));
  if(width===1440)assert.equal(before.plot,378,'seven-salon approved desktop chart budget');
  assert.ok(before.visible>=2,'visible actions and filters must remain available');
  if(width<680)assert.ok(before.tap,JSON.stringify(before));
  const more=day.locator('.xt .rb-more:visible');
  if(await more.count()){
    await more.click();
    const menu=day.locator('.xt .rb-overflow-panel:visible');
    await menu.waitFor();
    const items=await menu.locator('button:visible').evaluateAll(nodes=>nodes.map(e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,height:r.height,w:innerWidth,h:innerHeight};}));
    assert.ok(items.length>0&&items.every(x=>x.left>=-1&&x.right<=x.w+1&&x.top>=-1&&x.bottom<=x.h+1&&(width>=680||x.height>=44)),JSON.stringify(items));
    await p.keyboard.press('Escape');
    await menu.waitFor({state:'hidden'});
  }
  const spacing=await panel.evaluate(e=>[parseFloat(getComputedStyle(e).rowGap),parseFloat(getComputedStyle(e).getPropertyValue('--site-section-gap'))]);
  assert.equal(spacing[0],Number.isFinite(spacing[1])?spacing[1]:(width<680?12:14));
  assert.ok(await title.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  // The approved chart uses keyboard/pointer selection directly, not the retired readout dropdown.
  const plot=day.locator('.cc-plot');
  const chart=day.locator('[data-cards-chart]');
  await plot.waitFor({state:'visible'});
  assert.equal(await plot.getAttribute('tabindex'),'0');
  await plot.focus();
  await p.keyboard.press('Home');
  await chart.locator('[data-cc-tooltip]:visible').waitFor();
  assert.match(await chart.locator('[data-cc-tooltip]').innerText(),/01\.12/);
  await p.keyboard.press('ArrowRight');
  assert.match(await chart.locator('[data-cc-tooltip]').innerText(),/02\.12/);
  await p.keyboard.press('Enter');
  assert.equal(await chart.getAttribute('data-cc-pinned'),'');
  assert.match(await chart.locator('[data-cc-tooltip]').innerText(),/День закреплён/);
  await p.keyboard.press('Escape');
  assert.equal(await chart.getAttribute('data-cc-pinned'),null);
  assert.equal(await chart.locator('[data-cc-tooltip]').isVisible(),false);
  await p.evaluate(()=>{document.querySelector('link[href^="cards-compact.css"]').disabled=true;});
  await settle();
  const old=await stats();
  assert.equal(old.plot,before.plot,'approved graph height unchanged');
  assert.ok(before.h<old.h,JSON.stringify({before,old}));
  await p.evaluate(()=>{document.querySelector('link[href^="cards-compact.css"]').disabled=false;});
  await settle();
  assert.equal((await stats()).plot,before.plot,'restoring compact layout does not resize plot');
  assert.equal(await day.locator('[data-tg]').count(),0);
  assert.equal(await day.locator('[data-card-export-data]').isVisible(),false);
  assert.ok(await day.locator('[data-card-export-data] tbody tr').count()>0);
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
