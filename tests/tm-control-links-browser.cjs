const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+'/'))throw Error();
 res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{
 for(const [width,role,pref] of [[1440,'tm','light'],[390,'tm','dark'],[320,'tm','light'],[1280,'manager','light']]){
  const c=await browser.newContext({viewport:{width,height:900},colorScheme:pref,reducedMotion:'reduce',serviceWorkers:'block'});
  await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="'+role+'"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.evaluate(()=>{
   window.rowsTest=[{row:7,name:'Операторские РДО ММБ',value:'ID-TEST-A'},{row:9,name:'Кредиты',value:''},{row:12,name:'<img id="notHtml">',value:'<b id="notMarkup">'}];
   window.setTest=[];window.readTest=0;window.deferAuthTest=false;
   const call=api;
   api=async(body,opts)=>{
    if(body.action==='links_get'){readTest++;return {links:structuredClone(rowsTest)};}
    if(body.action==='links_set'){setTest.push({row:body.row,value:body.value});rowsTest.find(x=>x.row===body.row).value=body.value;return {ok:true};}
    if(body.action==='auth_log'&&deferAuthTest)return new Promise(r=>window.resolveAuthTest=r);
    return call(body,opts);
   };
  });
  const tab=async t=>{
   if(t==='links'){await p.evaluate(()=>setTab('links'));return;} // hidden in public demo; exercise the real route with a stub only
   if(width>=901)await p.locator('#tabseg [data-tab="'+t+'"]').click();
   else if(await p.locator('#mnav [data-mt="'+t+'"]').isVisible())await p.locator('#mnav [data-mt="'+t+'"]').click();
   else {await p.locator('#mnav [data-mt="__more"]').click();await p.locator('#msheet [data-mt="'+t+'"]').click();}
  };
  if(role==='manager'){
   assert.equal(await p.locator('#tabseg [data-tab=links]').count(),0);
   await p.evaluate(()=>{setTab('access');setTab('auth');setTab('links');});
   assert.equal(await p.evaluate(()=>readTest),0);
   assert.equal(await p.locator('#m-links .tcl-card').count(),0);assert.equal(await p.locator('#m-auth .card').count(),0);assert.equal(await p.locator('#m-access .card').count(),0);
   await c.close();console.log('PASS manager: all three frontend routes guarded');continue;
  }
  await tab('links');
  await p.locator('#m-links [data-tcl-edit="7"]').waitFor();assert.equal(await p.locator('#m-links .tcl-card').count(),3);
  assert.equal(await p.locator('#notHtml,#notMarkup').count(),0);
  assert.match(await p.locator('#m-links [data-tcl-edit="9"]').textContent(),/Добавить/);
  const dlg=p.locator('#m-links dialog'), edit=n=>p.locator('#m-links [data-tcl-edit="'+n+'"]').click(), save=dlg.locator('[data-tcl-save]');
  await edit(7);await dlg.waitFor();assert.equal(await save.isEnabled(),false);
  await dlg.locator('input').fill('=1');assert.equal(await save.isEnabled(),false);
  await dlg.locator('input').fill('ID-TEST-B');await dlg.locator('[data-tcl-cancel]').click();await dlg.waitFor({state:'detached'});
  assert.equal(await p.evaluate(()=>setTest.length),0);
  await edit(7);await dlg.locator('input').fill('ID-TEST-B');
  await p.evaluate(()=>{rowsTest[0].value='ID-OTHER-EDITOR';});
  await save.click();await p.getByText('ID-OTHER-EDITOR',{exact:true}).waitFor();assert.equal(await p.evaluate(()=>setTest.length),0);
  await edit(7);await dlg.locator('input').fill('ID-TEST-B');await save.click();await p.getByText('Сохранено: Операторские РДО ММБ',{exact:true}).waitFor();
  assert.deepEqual(await p.evaluate(()=>setTest),[{row:7,value:'ID-TEST-B'}]);assert.match(await p.locator('#m-links').textContent(),/ID-TEST-B/);
  if(width===1440){
   await p.screenshot({path:'/tmp/tm-control-links-live.png'});
   // A previous session's response must not populate a newly logged-out screen.
   await p.evaluate(()=>{deferAuthTest=true;});await tab('auth');
   await p.waitForFunction(()=>typeof resolveAuthTest==='function');
   await p.evaluate(()=>{showLogin('');resolveAuthTest({rows:[],users:[{name:'STALE REDACTED',role:'TM'}]});});
   await p.waitForTimeout(100);
   assert.equal(await p.evaluate(()=>AUC),null);
   assert.equal(await p.locator('#m-auth').textContent(),'');
   assert.equal(await p.locator('#m-links .tcl-card').count(),0);
  }
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'width '+width);
  assert.deepEqual(error,[]);
  console.log('PASS',width,'TM: link cards, confirmation, cancel, stale value, save, session guard and no overflow');
  await c.close();
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
