const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
   const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+'/'))throw Error();
   res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));
 }catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const executablePath=process.env.CHROMIUM,browser=await chromium.launch({...(executablePath?{executablePath}:{}),args:['--no-sandbox']});
 try{
 for(const role of ['tm','manager','seller']){
  const c=await browser.newContext({viewport:{width:role==='tm'?1440:390,height:900},reducedMotion:'reduce',serviceWorkers:'block'});await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="'+role+'"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);await p.locator('#siteBoot .sl-screen').waitFor({state:'hidden'});
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.evaluate(()=>{
   DATA={...DATA,accessRevision:'one'};
   const original=api;window.records=[];window.waiting=[];
   api=(q,o)=>{
     const source=q.action==='vmr_manual_get'&&q.statsOnly===true?'manual':q.action==='vmr_mine'||q.action==='tm_report'&&q.name==='vmr'?'official':'';
     if(!source)return original(q,o);
     records.push({source,action:q.action,fresh:q.fresh});
     return new Promise(resolve=>waiting.push({source,resolve}));
   };
   window.finishSource=(source,result)=>{
     const idx=waiting.findIndex(x=>x.source===source);
     if(idx<0)throw Error('Missing '+source);
     waiting.splice(idx,1)[0].resolve(result);
   };
   window.officialFixture={at:'fixture-official',grid:[['ТМ','ТТ','Дата проверки','Фио сотрудника','Оценка','1. Приветствие','Комментарий'],['Миллер','Учебная ТТ','01.12.2026','Иван Учебный','62%','0','Тематический комментарий']]};
   window.manualFixture={tm:true,snapshotAt:'fixture-manual',items:[{id:'one-visible',fio:'Анна Учебная',tt:'Учебная ТТ',date:'02.12.2026',score:72,answers:{'1':0},inSalon:true,received:true},{id:'office',fio:'Учебный офис',tt:'Другая ТТ',date:'02.12.2026',score:72,answers:{'1':0},inSalon:false,received:false}]};
  });
  const host=p.locator(role==='seller'?'#vmrc':'#m-vmr'), warning=host.locator('#vmrWarning'), chart=host.locator('.vmr-main-kpis');
  const enter=()=>p.evaluate(r=>{if(r==='seller')sellerNavigate('vmr');else setTab('vmr');},role);
  const leave=()=>p.evaluate(r=>{if(r==='seller')sellerNavigate('main');else setTab('results');},role);
  const pending=n=>p.waitForFunction(n=>window.waiting.length===n,n);
  const reply=(src,value)=>p.evaluate(([src,value])=>finishSource(src,value==='official'?officialFixture:value==='manual'?manualFixture:value),[src,value]);
  await p.evaluate(()=>{vmrReadReset();MYVMR=null;ANCACHE={};});
  await enter();await pending(2);
  assert.equal(await host.locator('[data-sl-report=vmr]').count(),1);
  await p.evaluate(()=>{window.joinedConsumer=vmrSources(vmrRole(),store.get('token'),false);});
  assert.equal(await p.evaluate(()=>records.length),2,'same-scope duplicate subscribers avoid network calls');
  await reply('manual','manual');
  await p.waitForFunction(()=>document.querySelector('#vmrWarning')?.textContent.includes('Ручные замеры: получено'));
  assert.equal(await chart.count(),0,'no stats while an independent source is pending');
  await reply('official','official');await chart.waitFor();assert.equal(await warning.isVisible(),false);
  assert.equal(await p.evaluate(()=>ANCACHE.vmrReviewPartial),false);
  const [whole,manual]=await p.evaluate(()=>[ANCACHE.vmrStats.length,ANCACHE.vmrStats.filter(x=>x.source==='manual').length]);
  assert.equal(whole,role==='tm'?3:2);assert.equal(manual,role==='tm'?2:1);
  await leave();await enter();await pending(2);
  await chart.waitFor();assert.match(await warning.textContent(),/предыдущей полной загрузки/);
  assert.equal(await host.locator('[data-sl-report=vmr]').count(),0,'immediate cached draw on revisit');
  await p.evaluate(()=>{window.savedChart=document.querySelector('.vmr-main-kpis');});
  await reply('official','official');await reply('manual','manual');await warning.waitFor({state:'hidden'});
  assert.equal(await p.evaluate(()=>document.querySelector('.vmr-main-kpis')===savedChart),true,'identical source timestamps do not repaint the report twice');
  await leave();await enter();await pending(2);await chart.waitFor();
  await reply('manual','manual');await reply('official',{error:'network'});await host.locator('[data-vmr-partial]').waitFor();
  assert.equal(await chart.count(),0,'no partial KPIs after a source fails');
  await host.locator('[data-vmr-filters]').click();
  await host.locator('#vmrFilters [name="src"]').selectOption('manual');
  await host.locator('#vmrFilters button[type=submit]').click();
  assert.equal(await chart.count(),0,'filters cannot turn partial rows into KPIs');
  assert.match(await host.locator('[data-vmr-partial]').innerText(),role==='seller'?/Учебная ТТ/:/Анна Учебная/i);
  assert.equal(await host.locator('[data-vmr-export]').count(),0);
  await host.locator('#vmrHistory').waitFor();
  await leave();await p.evaluate(()=>{DATA={...DATA,accessRevision:'two'};});await enter();await pending(2);
  assert.equal(await chart.count(),0,'prior revision may not paint on a new privilege scope');
  await reply('official',{error:'forbidden'});await reply('manual','manual');
  await p.waitForFunction(()=>document.querySelector('#vmrWarning')?.textContent.includes('ММБ: не загрузилось'));
  await host.getByText('Сводная статистика пока недоступна.',{exact:false}).waitFor();
  assert.equal(await host.locator('[data-vmr-partial]').count(),0,'access refusal prevents fallback to previously visible rows');
  assert.equal(await p.evaluate(()=>records.map(x=>x.action).includes('vmr_mine')),role!=='tm');
  assert.deepEqual(error,[]);
  console.log('PASS',role,'two independent read statuses, one coalesced pair, immediate revisits, partial individual filters, authorization and revision isolation');
  await c.close();
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
