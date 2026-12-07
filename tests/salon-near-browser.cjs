const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const names=['Казань · Салон на Лесной','Казань · Очень длинное название торгового центра «Северо-восточное отделение у Центрального рынка»','Арск · Салон у вокзала','Кукмор · Площадь'];
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+'/'))throw Error();
 res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const executablePath=process.env.CHROMIUM,browser=await chromium.launch({...(executablePath?{executablePath}:{}),args:['--no-sandbox']});
 try{
 for(const [width,theme,scheme,touch] of [[1440,'classic','light',false],[1366,'comic','dark',false],[1024,'style','light',false],[390,'pixel','dark',true],[320,'comic','light',true]]){
  const c=await browser.newContext({viewport:{width,height:900},hasTouch:touch,isMobile:touch,colorScheme:scheme,reducedMotion:'no-preference',serviceWorkers:'block'});await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="tm"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.locator('#btnTheme').click();await p.locator('#themePanel [data-pre="'+theme+'"]').click();await p.locator('#thX').click();
  await p.evaluate(names=>{
   const d=DATA, salons=names.map((name,i)=>({...d.salons[i%d.salons.length],name}));
   const row=(name,brand,known)=>({name,brand,tr:known?{plan:654000, fact:50021,fc:1234567}:{plan:null,fact:null,fc:null},cv:known?{plan:.182,fact:.227}:{plan:null,fact:null}});
   const near={asOf:'10.12.2026',dim:31,passed:10,groups:names.map((name,i)=>({salon:name,own:row(i===0?'Билайн: длинное название собственного салона у северного входа '+name:name,'БЛН',i!==1),
    near: Array.from({length:i===0?3:i===1?2:1},(_,j)=>row((j===0&&i===1?'Сопоставляемый оператор с очень длинным адресом на три строки: ':'')+name,['МТС','МФ','Т2'][j],j%2===0))}))};
   window.__nearFixture={...d,salons,near};SEL='all';paint(window.__nearFixture);setTab('results');
  },names);
  const panel=p.locator('#m-results .nr-panel'),group=panel.locator('.nr-blk');
  await panel.waitFor();assert.equal(await group.count(),4);
  const geometry=()=>panel.evaluate(el=>{
   const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom};};
   return [...el.querySelectorAll('.nr-blk')].map(g=>{
    const header=rect(g.querySelector('.nr-gh')), topic=rect(g.querySelector('.nr-gh h3')), subtitle=rect(g.querySelector('.nr-gh p'));
    const rows=[...g.querySelectorAll('.nr-row')].map(r=>({box:rect(r),metric:rect(r.querySelector('.nr-m')),forecast:rect(r.querySelector('.nr-m>div:nth-child(3) small')),progress:rect(r.querySelector('.nr-progress'))}));
    return {header,topic,subtitle,rows};
   });
  });
  const boxes=await geometry();
  assert.ok(boxes.every(g=>g.subtitle.y>=g.topic.bottom),'subtitle is always separate');
  assert.ok(boxes.every(g=>g.rows.every(r=>r.progress.h>=3)),'every card reserves progress height');
  assert.deepEqual((await group.first().locator('.nr-row').count()),4);
  assert.deepEqual((await group.nth(1).locator('.nr-row').count()),3);
  assert.equal(await panel.locator('.nr-m small').filter({hasText:'Прогноз на месяц'}).count(),11);
  const visualGroups=boxes.filter(g=>Math.abs(g.header.y-boxes[0].header.y)<1);
  if(width>=1366)assert.equal(visualGroups.length,3,JSON.stringify(boxes.map(g=>g.header)));
  if(width>=1024)assert.ok(visualGroups.length>=2);
  if(touch)assert.equal(visualGroups.length,1);
  for(const g of visualGroups){
   assert.ok(Math.abs(g.subtitle.y-visualGroups[0].subtitle.y)<=1,'subtitles align even if the group name wraps');
   for(const [i,row] of g.rows.entries()){
    const item=visualGroups[0].rows[i];
    if(item)for(const prop of ['box','metric','forecast','progress'])assert.ok(Math.abs(row[prop].y-item[prop].y)<=1,JSON.stringify({width,prop,first:item[prop],other:row[prop]}));
   }
  }
  assert.ok(await panel.locator('.nr-m small').evaluateAll(nodes=>nodes.every(e=>getComputedStyle(e).textOverflow!=='ellipsis'&&e.scrollWidth<=e.clientWidth+1&&e.scrollHeight<=e.clientHeight+1)), 'full metric labels fit');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.equal(await panel.evaluate(n=>getComputedStyle(n).animationName),'none');
  if(process.env.NEAR_SHOTS){await panel.evaluate(e=>scrollTo({top:Math.max(0,scrollY+e.getBoundingClientRect().top-78),behavior:'instant'}));await p.screenshot({path:path.join(process.env.NEAR_SHOTS,'near-'+width+'.png')});}
  const defaultSelected=await p.evaluate(()=>SEL);assert.equal(defaultSelected,'all');
  const picker=p.locator('#m-results [data-tp-salon="1"]');
  if(await picker.isVisible())await picker.click();
  else await p.evaluate(()=>{SEL='1';renderManager(DATA);});
  await p.waitForFunction(()=>String(SEL)==='1');
  assert.equal(await group.count(),1);
  assert.equal(await group.locator('h3').innerText(),names[1]);
  assert.match(await group.locator('.nr-row').first().innerText(),/ваш салон/);
  // Missing values stay missing and a known forecast/percentage remains unchanged.
  assert.match(await group.locator('.nr-row').first().locator('.nr-m').innerText(),/План трафика\s+—/);
  assert.match(await group.locator('.nr-row').nth(1).locator('.nr-m').innerText(),/22,70%/);
  await p.evaluate(()=>{SEL='all';renderManager(DATA);});
  assert.equal(await group.count(),4);
  assert.deepEqual(error,[]);
  console.log('PASS',width,theme,scheme,'shared origin/rows/subtitle; complete captions; progress; filter and no animation');
  await c.close();
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
