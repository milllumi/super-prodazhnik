const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const names=['Алёна Тестова','Борис Тестов','Вера Примерова','Глеб Примеров','Лишняя РТТ'];
const alpha='Салон Север · Проспект 12', beta='Салон Центр · Площадь 8';
const report={month:'Декабрь 2026',groups:[],weeks:[],rows:[
 {name:names[0],role:'Продавец',tt:'Север',ttFull:alpha,rate:180,workH:60,planH:150,perH:100,total:6000,fc:15000,prot:true,protNow:4800,protFc:12000,fcProt:27000,totalProt:10800,groups:{}},
 {name:names[1],role:'Продавец',tt:'Север',ttFull:alpha,rate:180,workH:60,planH:150,perH:220,total:13200,fc:33000,prot:false,protNow:0,protFc:0,fcProt:33000,totalProt:13200,groups:{}},
 {name:names[2],role:'Продавец',ttFull:beta,rate:null,workH:0,planH:0,perH:null,total:0,fc:null,prot:false,protNow:0,protFc:0,fcProt:null,totalProt:0,groups:{}},
 {name:names[3],role:'Продавец',ttFull:beta,rate:180,workH:40,planH:0,perH:100,total:4000,fc:null,prot:true,protNow:3200,protFc:0,fcProt:null,totalProt:7200,groups:{}},
 {name:names[4],role:'РТТ',ttFull:beta,rate:100,workH:40,planH:120,perH:300,total:12000,fc:36000,prot:false,protNow:0,protFc:0,fcProt:36000,groups:{}}
]};
const expected=[
 [alpha,names[0],'На защите',6000,15000,4800,12000,10800,27000,4800/10800*100,12000/27000*100],
 [alpha,names[1],'Без защиты',13200,33000,0,0,13200,33000,0,0],
 [beta,names[3],'На защите',4000,'—',3200,'—',7200,'—',3200/7200*100,'—'],
 [beta,names[2],'Не определено',0,'—','—','—','—','—','—','—']
];
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
  const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
  if(!f.startsWith(root+'/'))throw Error();
  res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));
 }catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const executablePath=process.env.CHROMIUM,browser=await chromium.launch({...(executablePath?{executablePath}:{}),args:['--no-sandbox']});
 try{
 const cases=[[1440,'light','style'],[320,'light','classic'],[390,'dark','style'],[1440,'dark','pixel'],[800,'light','comic'],[1440,'dark','classic'],[390,'light','pixel'],[1440,'dark','comic']];
 for(const [width,scheme,preset] of (process.env.BPG_PREVIEW_ONLY?cases.filter(c=>c[2]==='style'):cases)){
  const c=await browser.newContext({viewport:{width,height:900},colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:true});
  await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="tm"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.evaluate(({r,preset,scheme})=>{
    const before=api;window.__dlRequests=[];
    api=(params,opts)=>{
      if(params.action!=='dl_bonus')return before(params,opts);
      window.__dlRequests.push(params);
      return Promise.resolve(r);
    };
    const t=JSON.parse(store.get('theme:'+store.get('login'))||'{}');
    store.set('theme:'+store.get('login'),JSON.stringify({...t,pre:preset,scheme,layout:true}));
    themeLoad();
    setTab('dl');
  },{r:report,preset,scheme});
  // Let the initial report paint before clicking the freshly created tabs.
  await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  await p.locator('#m-dl [data-dlv="bonus"]').click();
  const pane=p.locator('#m-dl .dl-prot'),table=pane.getByRole('table');
  await pane.getByRole('heading',{name:'Защита бонуса по салонам'}).waitFor();
  assert.equal(await p.locator('html').getAttribute('data-pre'),preset);
  assert.equal(await p.locator('html').getAttribute('data-theme'),scheme);
  assert.deepEqual(await table.locator('thead th').allTextContents(),['Салон / сотрудник','Статус','Факт бонуса','Прогноз бонуса','Факт защиты','Прогноз защиты']);
  assert.equal(await pane.locator('.bpg-salon').count(),2);
  assert.equal(await pane.locator('.bpg-note').isVisible(),true);
  assert.match(await pane.locator('.dl-hero').innerText(),/12\s*000\s*₽[\s\S]*по 2 из 4/);
  assert.match(await pane.locator('.dl-hero').innerText(),/8\s*000\s*₽[\s\S]*по 3 из 4/);
  assert.equal(await pane.locator('.bpg-group').count(),3);
  assert.equal(await pane.locator('.bpg-person').count(),4,'Include protected, unprotected and unevaluable sellers; exclude RТТ');
  assert.match(await pane.locator('.bpg-total').innerText(),/23\s*200\s*₽/);
  const known=pane.locator('.bpg-group').first();
  assert.match(await known.innerText(),/60\s*000\s*₽/,'Legacy covered bonus forecast in salon summary');
  assert.match(await known.innerText(),/19\s*200\s*₽/);
  assert.match(await known.innerText(),/48\s*000\s*₽/);
  const first=pane.getByRole('button',{name:alpha});
  const second=pane.getByRole('button',{name:beta});
  await first.focus();await p.keyboard.press('Space');assert.equal(await first.getAttribute('aria-expanded'),'false');
  await second.focus();await p.keyboard.press('Enter');assert.equal(await second.getAttribute('aria-expanded'),'true');
  assert.ok(await second.evaluate(el=>document.activeElement===el));
  assert.match(await pane.locator('.bpg-group').nth(1).locator('[data-bpg-field=protectNow]').innerText(),/3\s*200\s*₽[\s\S]*по 1 из 2/);
  const unknown=pane.locator('.bpg-person').filter({hasText:names[2]});
  assert.match(await unknown.innerText(),/Не определено/);
  assert.match(await unknown.locator('[data-bpg-field=bonusNow]').innerText(),/0 ₽/,'Real zero not missing');
  assert.match(await unknown.locator('[data-bpg-field=bonusFc]').innerText(),/—/);
  const target=pane.locator('.bpg-person').filter({hasText:names[3]});
  assert.match(await target.locator('[data-bpg-field=protectNow]').innerText(),/3\s*200\s*₽/);
  assert.match(await target.locator('[data-bpg-field=protectFc]').innerText(),/—/);
  assert.match(await target.locator('[data-bpg-field=protectNow] .bpg-portion').innerText(),/44,4% от итога 7\s*200\s*₽/);
  assert.equal(await target.locator('[data-bpg-field=protectFc] .bpg-portion').count(),0);
  assert.match(await pane.locator('.bpg-total [data-bpg-field=protectFc]').innerText(),/12\s*000\s*₽[\s\S]*по 2 из 4[\s\S]*20% от итога 60\s*000\s*₽/);
  await first.click();
  const paid=pane.locator('.bpg-person').filter({hasText:names[0]});
  assert.match(await paid.locator('[data-bpg-field=protectNow]').innerText(),/4\s*800\s*₽[\s\S]*44,4% от итога 10\s*800\s*₽/);
  assert.match(await paid.locator('[data-bpg-field=protectFc]').innerText(),/12\s*000\s*₽[\s\S]*44,4% от итога 27\s*000\s*₽/);
  const non=pane.locator('.bpg-person').filter({hasText:names[1]});
  assert.match(await non.innerText(),/Без защиты/);
  assert.match(await non.locator('[data-bpg-field=protectNow]').innerText(),/0 ₽[\s\S]*0% от итога 13\s*200\s*₽/);
  assert.equal(await pane.locator('.xt button[data-x=img]').count(),1);
  assert.equal(await pane.locator('.xt button[data-x=xl]').count(),1);
  assert.ok(await pane.evaluate(el=>{
    const [image,xl]=el.querySelectorAll('.xt button'), title=el.querySelector('h2').getBoundingClientRect();
    const [a,b]=[image,xl].map(x=>x.getBoundingClientRect());
    return b.left>=a.right&&a.width>=44&&a.height>=44&&b.height>=44&&
      (title.bottom<=a.top||title.right<=a.left)&&image.scrollWidth<=image.clientWidth&&xl.scrollWidth<=xl.clientWidth;
  }),'Readable and nonoverlapping action captions, separate from title');
  assert.deepEqual(await pane.evaluate(el=>cardSheets(el)[1].rows.slice(1)),expected);
  const legend=pane.locator('.bpg-legend');
  assert.match(await legend.innerText(),/Заработанный бонус[\s\S]*Доплата по защите/);
  const ratio=paid.locator('[data-bpg-field=protectFc] .bpg-split');
  assert.equal(await ratio.getAttribute('aria-hidden'),'true','Numbers/labels already announce the ratio');
  assert.equal(await ratio.evaluate(e=>Array.from(e.children,x=>parseFloat(x.style.width)).reduce((a,b)=>a+b,0)),100);
  assert.ok(Math.abs((await ratio.locator('.bpg-split-topup').evaluate(e=>parseFloat(e.style.width)))-44.44444)<0.001);
  assert.equal(await non.locator('[data-bpg-field=protectNow] .bpg-split-topup').evaluate(e=>parseFloat(e.style.width)),0);
  assert.equal(await unknown.locator('.bpg-split').count(),0);
  const filter=pane.getByLabel('Статус сотрудника');
  const totalBefore=await pane.locator('.bpg-total').innerText();
  await filter.focus();
  assert.ok(await filter.evaluate(e=>document.activeElement===e&&e.getBoundingClientRect().height>=44));
  for(const [status,n] of [['yes',2],['no',1],['unknown',1]]){
    await filter.selectOption(status);
    assert.equal(await pane.locator('.bpg-result').innerText(),n+' из 4');
    assert.equal(await pane.locator('.bpg-person:visible').count(),n);
    assert.equal(await pane.locator(`.bpg-person[data-bpg-status=${status}]:visible`).count(),n);
    assert.equal(await pane.locator('.bpg-total').innerText(),totalBefore,'Filter does not affect totals');
    assert.deepEqual(await pane.evaluate(el=>cardSheets(el)[1].rows.slice(1)),expected,'Filter does not affect Excel');
    assert.equal(await filter.locator('option[selected]').getAttribute('value'),status,'PNG clone keeps the current filter name');
  }
  await first.click();
  assert.match(await pane.locator('.bpg-filter-empty:visible').innerText(),/нет сотрудников с выбранным статусом/);
  await filter.selectOption('all');
  assert.equal(await pane.locator('.bpg-result').innerText(),'4 из 4');
  assert.equal(await pane.locator('.bpg-person:visible').count(),4,'Reset restores prior salon folds');

  assert.deepEqual(await pane.evaluate(el=>cardSheets(el)[0].rows[1]),[alpha,'1 из 2',4800,12000,60000,19200,48000,1,0,'2 из 2','2 из 2','2 из 2','2 из 2','2 из 2']);
  assert.deepEqual(await pane.evaluate(el=>cardSheets(el)[0].rows.at(-1)),['Итого','2 из 4',8000,12000,60000,23200,48000,1,1,'3 из 4','2 из 4','2 из 4','4 из 4','2 из 4']);
  assert.ok(await pane.evaluate(e=>document.documentElement.scrollWidth<=innerWidth+1&&e.querySelector('.bpg-layout').scrollWidth<=e.querySelector('.bpg-layout').clientWidth+2),'No page/card overflow');
  if(width<=390){
   assert.equal(await known.locator('.bpg-caption').first().isVisible(),true);
   assert.ok(await first.evaluate(e=>e.getBoundingClientRect().height>=44));
  }
  if(width===1440&&scheme==='light'){
    const edge=await p.evaluate(()=>{
      const synthetic=[
        {name:'Тест: нулевой итог',tt:'Тест',rate:0,perH:0,workH:60,planH:100,total:0,fc:0,prot:false,protNow:0,protFc:0},
        {name:'Тест: нет итога',tt:'Тест',rate:1,perH:0,workH:60,planH:100,total:null,fc:null,prot:true,protNow:100,protFc:0},
        {name:'Тест: запасной расчёт',tt:'Тест',rate:1,perH:0,workH:60,planH:100,total:200,fc:600,prot:true,protNow:100,protFc:400}
      ], host=document.createElement('template');host.innerHTML=BonusProtection.render(synthetic);
      const card=host.content.firstElementChild;
      BonusProtection.bind(card,synthetic);
      const rows=Array.from(card.querySelectorAll('.bpg-person'));
      return {
        noCohortMix:card.querySelector('.bpg-total [data-bpg-field=protectNow] .bpg-portion')===null, zeroNoBar:!rows.find(x=>x.textContent.includes('нулевой итог')).querySelector('.bpg-split'),
        consistentForecast:card.querySelector('.bpg-total [data-bpg-field=protectFc] .bpg-portion')?.textContent,
        amounts:Object.fromEntries(rows.map(row=>[row.querySelector('th').textContent,row.querySelector('[data-bpg-field=protectNow] .bpg-portion')?.textContent??null])),
        excel:cardSheets(card)[1].rows.slice(1).map(x=>[x[1],...x.slice(7)])
      };
    });
    assert.ok(edge.noCohortMix);assert.ok(edge.zeroNoBar);
    assert.match(edge.consistentForecast,/40% от итога 1\s*000\s*₽/);
    assert.match(edge.amounts['Тест: нулевой итог'],/Итого 0 ₽ · доля —/);
    assert.equal(edge.amounts['Тест: нет итога'],null);
    assert.match(edge.amounts['Тест: запасной расчёт'],/33,3% от итога 300 ₽/);
    assert.deepEqual(edge.excel.find(x=>x[0]==='Тест: нулевой итог').slice(1),[0,0,'—','—']);
    const blob=await pane.evaluate(el=>cardToBlob(el).then(x=>({type:x.type,size:x.size})));
    assert.equal(blob.type,'image/png');assert.ok(blob.size>20000);
    await second.click();
    assert.equal(await pane.evaluate(el=>cardSheets(el)[1].rows.length),5,'Excel keeps all employees even if collapsed');
    await pane.locator('.xt > .rb-more').click();const dl=p.waitForEvent('download');await pane.locator('.xt button[data-x=xl]').click();assert.match((await dl).suggestedFilename(),/\.xls[x]?$/);
    await second.click();
  }
  if(process.env.SHOTS&&preset==='style'){
    await p.addStyleTag({content:'html{scroll-behavior:auto!important}#m-dl .dl-prot{animation:none!important}body.isdemo::after{display:none!important}#app>.top,#m-dl>.rp-top,#m-dl>.rdl-nav{position:static!important}#mnav,#xtoast{display:none!important}'});
    const image=path.join(process.env.SHOTS,width===1440?'Защита-бонуса-ПК.png':'Защита-бонуса-телефон.png');
    await p.mouse.move(0,0);await p.evaluate(()=>document.activeElement?.blur());
    await pane.screenshot({path:image,animations:'disabled'});
  }
  await p.evaluate(r=>{const el=document.querySelector('#m-teambonus');el.innerHTML=dlBonusPane(r,true);},report);
  assert.equal(await p.locator('#m-teambonus .dl-prot').count(),0,'No full DL protection section in manager team bonus');
  assert.equal(await p.evaluate(()=>window.__dlRequests.length),1,'No added API call or changed scope');
  assert.deepEqual(error,[]);
  console.log('PASS',width,scheme,preset,'groups, keyboard, protected/unprotected/unknown, zero, authorized XLS and PNG, no overflow');
  await c.close();
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
