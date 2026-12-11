const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const root=process.argv[2]?path.resolve(process.argv[2]):path.resolve(__dirname,'..');
const shell=process.env.CHROMIUM;
(async()=>{
 const server=http.createServer(async(req,res)=>{
  try{const u=new URL(req.url,'http://127.0.0.1'), file=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
  if(!file.startsWith(root+'/'))throw Error('wrong path');
  res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(file)]||'application/octet-stream');
  res.end(await fs.readFile(file));}catch{res.statusCode=404;res.end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({...(shell?{executablePath:shell}:{}),args:['--no-sandbox']});
 try{
  for(const [role,width,height,scheme] of [['seller',1440,900,'light'],['seller',1440,900,'dark'],['manager',390,844,'dark'],['manager',320,780,'light'],['tm',1440,900,'light']]){
   const ctx=await browser.newContext({viewport:{width,height},colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block'});
   await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
   await ctx.addInitScript(()=>localStorage.setItem('ny','0'));
   const p=await ctx.newPage();p.setDefaultTimeout(7500);const errors=[],requested=[];
   p.on('pageerror',err=>errors.push(err.message));p.on('request',req=>requested.push(req.url()));
   await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
   await p.locator('#btnIntranet').click();await p.locator('[data-demo="'+role+'"]').click();
   await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
   if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
   const pick=async n=>{await p.locator('#btnTheme').click();await p.locator('#themeLayout').setChecked(n==='renewed');if(n==='renewed')await p.locator('#thSchemeSelect').selectOption(scheme);await p.locator('#thX').click();};
   const host=p.locator(role==='seller'?'#attc':'#m-attach');
   const open=async()=>{
    if(role==='seller'&&width>=1024) await p.locator('#attachSellerNav [data-attach-nav="attach"]').click();
    else if(width<900){await p.locator('#mnav [data-mt="__more"]').click();await p.locator('#msheet [data-mt="attach"]').click();}
    else await p.locator('#tabseg [data-tab="attach"]').click();
    await host.locator('.att-renewed').waitFor();
   };
   await pick('renewed');
   assert.equal(await p.locator('link[data-renewed-style]').evaluateAll(links=>{const selected=links.filter(el=>new URL(el.href).pathname.split('/').pop()==='theme-attach.css');if(selected.length!==1)throw Error('Exactly one Attachment theme stylesheet is required');return selected[0].media;}),'all');
   await open();
   assert.equal(await p.locator('#wrap').getAttribute('data-tab'),'attach');
   assert.equal(await host.getByRole('heading',{name:'Аттачмент',exact:true}).count(),1);
   if(role==='seller'){
    for(const id of ['#mainc','#pointc','#vmrc','#bonusc'])assert.equal(await p.locator(id).first().isVisible(),false,id);
    assert.ok(await p.locator('#sellerRail #ratingCard').isVisible());
    assert.equal(await p.locator('#attachSellerNav [data-attach-nav="attach"]').getAttribute('aria-current'),'page');
   }
   for(const selector of ['[data-att-metric="pieces"]','[data-att-metric="share"]','[data-att-jump]']){
    const b=await host.locator(selector).boundingBox();assert.ok(b&&b.y>=0&&b.y+b.height<(width<900?height-62:height),JSON.stringify({role,width,selector,b}));
   }
   const actual = await host.locator('[data-att-metric="share"] strong').innerText();
   assert.equal(actual,await p.evaluate(()=>fmt(attPct(ATTR.tot.none,ATTR.tot.n))+'%'));
   assert.equal(await host.locator(':scope .at-flt').count(),0);
   const penetration=host.locator('.at-penetration');
   assert.equal(await penetration.locator('.at-penetration-row').count(),7);
   assert.equal(await penetration.getByText('Ориентир 40%',{exact:true}).count(),2);
   assert.equal(await penetration.getByText(/провал/i).count(),0);
   assert.equal(await host.getByText(/как считаем показатели/i).count(),0);
   for(const row of await penetration.locator('.at-penetration-row').all()){
    const boxes=await row.evaluate(el=>['.at-n','.at-b','.at-v'].map(k=>el.querySelector(k).getBoundingClientRect().toJSON()));
    const intersects=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
    assert.ok(!intersects(boxes[0],boxes[1])&&!intersects(boxes[0],boxes[2])&&!intersects(boxes[1],boxes[2]));
   }
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   if(process.env.ATT_SHOTS&&((role==='seller'&&scheme==='light')||(role==='manager'&&width===390)))await p.screenshot({path:path.join(process.env.ATT_SHOTS,`actual-${role}-${width}-${scheme}.png`)});
   const trigger=host.locator('[data-att-filter-open]'), dlg=host.locator('[data-att-filter-dialog]');
   await trigger.click();
   assert.equal(await dlg.locator('#atSalon').count(),role==='seller'?0:1);
   await dlg.locator('#atPer').selectOption('1');
   assert.equal(await p.evaluate(()=>ATT_UI.per),'');
   await dlg.getByRole('button',{name:'Применить'}).click();
   assert.equal(await p.evaluate(()=>ATT_UI.per),'1');
   assert.match(await host.locator('.att-snapshot').innerText(),/Последний день/);
   assert.equal(await trigger.evaluate(e=>document.activeElement===e),true);
   await trigger.click();await dlg.getByRole('button',{name:'Сбросить'}).click();await dlg.getByRole('button',{name:'Применить'}).click();
   assert.equal(await p.evaluate(()=>ATT_UI.per),'');
   await host.locator('[data-att-jump]').click();
   assert.equal(await host.locator('[data-att-receipts]').evaluate(el=>document.activeElement===el),true);
   await host.locator('[data-atf="none"]').click();
   assert.equal(await host.locator('[data-atf="none"]').getAttribute('aria-pressed'),'true');
   assert.equal(await host.locator('.at-ck:not([hidden])').count(),Math.min(5,await host.locator('.at-ck').count()));
   if(await host.locator('[data-att-more]').isVisible()){
    await host.locator('[data-att-more]').click();
    assert.ok(await host.locator('.at-ck:not([hidden])').count()>5);
   }
   const candidate=await p.evaluate(()=>{
    const ids=new Set((ATTR.taskChecks||[]).map(r=>r.id));
    return ATTR.checks.filter(r=>!r.it.length).slice(0,5).find(r=>!ids.has(attTaskKey(r)))?.c||null;
   });
   if(candidate){
    await host.locator('[data-atc="'+candidate+'"]').click();
    await p.locator('#atq').getByText('Нет допов, учитываемых в аналитике').waitFor();
    assert.equal(await p.locator('#atqT').count(),0);await p.locator('#atqX').click();
   }
   await host.locator('[data-att-tasks]').click();
   await p.getByRole('heading',{name:'Только телефон в чеке'}).waitFor();
   if(role==='seller')assert.equal(await p.locator('#tasksModal [data-tk]').count(),0);
   else assert.equal(await p.locator('#tasksModal [data-tk="att"]').getAttribute('aria-pressed'),'true');
   assert.ok(await p.evaluate(()=>TASK_RECEIPTS.taskChecks.every(c=>!c.it.length)));
   await p.keyboard.press('Escape');
   if(role!=='seller'){
    const table=host.locator('[data-att-table]').first();
    const counts=()=>table.locator('thead th').evaluateAll(c=>c.filter(q=>q.getBoundingClientRect().width>0).length);
    if(width<670){
     const choice=table.locator('select');await choice.selectOption('2');
     assert.equal(await counts(),3);
     assert.equal(await table.evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);
    }else{
     assert.equal(await table.locator('select').isVisible(),false);
     assert.equal(await counts(),await table.locator('thead th').count());
    }
   }
   const original=await p.evaluate(()=>ATTR.tot.n);
   await p.evaluate(()=>{ATTR={...ATTR,checks:ATTR.checks.slice(1)};return loadAttach();});
   assert.match(await host.innerText(),/неполную детализацию/);
   assert.equal(await host.locator('[data-att-filter-open], [data-att-jump], [data-att-receipts]').count(),0);
   assert.equal(await p.evaluate(()=>ATTR.tot.n),original);
   assert.equal(await host.locator('[data-att-metric="share"] strong').innerText(),actual);
   await p.evaluate(()=>loadAttach(true));
   await pick('classic');
   assert.equal(await p.locator('link[data-renewed-style]').evaluateAll(links=>{const selected=links.filter(el=>new URL(el.href).pathname.split('/').pop()==='theme-attach.css');if(selected.length!==1)throw Error('Exactly one Attachment theme stylesheet is required');return selected[0].media;}),'not all');
   assert.equal(await host.locator('.att-renewed').count(),0);
   await host.locator('.at-hero').waitFor();
   assert.equal(await p.locator('#attachSellerNav').isVisible(),role==='seller'&&width>=1024);
   assert.equal(await host.locator('.at-flt #atPer').isVisible(),true);
   assert.equal(await host.locator('.at-hero .hero-row>div').count(),4);
   assert.equal(await p.locator('#tabseg [data-tab="attach"]').getAttribute('aria-label'),'Attachment');
   assert.deepEqual(errors,[]);
   assert.ok(requested.some(u=>new URL(u).origin===origin&&new URL(u).pathname==='/theme-attach.js'));
   console.log(`PASS ${role} ${width} ${scheme}: actual navigation, first-fold metrics, filter, exact Tasks split, table, partial data, classic regression`);
   await ctx.close();
  }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exitCode=1;});
