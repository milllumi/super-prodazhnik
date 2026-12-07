const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const names=['Кукмор Ленина 30Б БЛН ТЦ Ратмир','Проверочный салон А'];
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+'/'))throw Error();
 res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const executablePath=process.env.CHROMIUM,browser=await chromium.launch({...(executablePath?{executablePath}:{}),args:['--no-sandbox']});
 try{
 for(const [width,theme,scheme,touch] of [[1440,'classic','light',false],[1024,'comic','dark',false],[390,'pixel','dark',true],[320,'style','light',true]]){
  const c=await browser.newContext({viewport:{width,height:900},hasTouch:touch,isMobile:touch,colorScheme:scheme,reducedMotion:'no-preference',serviceWorkers:'block'});await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="tm"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.locator('#btnTheme').click();await p.locator('#themePanel [data-pre="'+theme+'"]').click();await p.locator('#thX').click();
  await p.evaluate(names=>{
   const d=DATA,salons=names.map((name,i)=>({...d.salons[i%d.salons.length],name}));
   const row=(name,brand,known,relation)=>({name,brand,relation,tr:known?{plan:20.5, fact:26.2,fc:131}:{plan:null,fact:null,fc:null},cv:known?{plan:.042,fact:.0153}:{plan:null,fact:null}});
   const near={asOf:'10.12.2026',dim:30,passed:6,groups:[
    {salon:names[0],own:row(names[0],'БЛН',true),near:[row('Кукмор Ленина 30Б МФ ТЦ Ратмир','МФ',true),row('Кукмор Ленина 19 Т2','Т2',true,'nearby-address')]},
    {salon:names[1],own:row(names[1],'БЛН',true),near:[row('Проверочный салон Б','МТС',true)]}
   ]};
   window.__nearFixture={...d,salons,near};SEL='all';paint(window.__nearFixture);setTab('results');
  },names);
  const panel=p.locator('#m-results .nr-panel'),group=panel.locator('.nr-blk');
  await panel.waitFor();assert.equal(await group.count(),2);
  assert.equal(await group.first().locator('.nr-gh p').innerText(),'и салоны рядом');
  assert.equal(await group.nth(1).locator('.nr-gh p').innerText(),'и салоны на этом же адресе');
  assert.equal(await group.first().locator('.nr-row').count(),3);
  assert.equal(await group.nth(1).locator('.nr-row').count(),2);
  assert.equal(await panel.locator('.nr-near-note').count(),1);
  const t2=group.first().locator('.nr-br-t2');
  assert.equal(await t2.locator('.nr-n').innerText(),'Кукмор Ленина 19 Т2');
  assert.equal(await t2.locator('.nr-near-note').innerText(),'другой адрес');
  assert.deepEqual(await t2.locator('.nr-m b').allTextContents(),['21','26','131','1,53%']);
  assert.match(await t2.locator('.nr-m em').innerText(),/план 4,20%/);
  const boxes=await group.evaluateAll(list=>list.map(e=>{const b=e.getBoundingClientRect();return [b.x,b.y]}));
  if(touch)assert.ok(Math.abs(boxes[0][0]-boxes[1][0])<1&&boxes[1][1]>boxes[0][1]);
  else assert.ok(Math.abs(boxes[0][1]-boxes[1][1])<1&&boxes[1][0]>boxes[0][0]);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.ok(await t2.locator('.nr-near-note').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  if(process.env.NEAR_SHOTS){await panel.evaluate(e=>scrollTo({top:Math.max(0,scrollY+e.getBoundingClientRect().top-78),behavior:'instant'}));await p.screenshot({path:path.join(process.env.NEAR_SHOTS,'kukmor-'+width+'.png')});}
  await p.evaluate(()=>{SEL='1';renderManager(DATA);});
  assert.equal(await group.count(),1);
  assert.equal(await panel.locator('.nr-near-note').count(),0);
  assert.equal(await group.locator('h3').innerText(),names[1]);
  await p.evaluate(()=>{SEL='0';renderManager(DATA);});
  assert.equal(await group.count(),1);assert.equal(await t2.isVisible(),true);
  assert.deepEqual(error,[]);
  console.log('PASS',width,theme,scheme,'true T2 address, numeric display, responsive grid, exact selected scope');
  await c.close();
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
