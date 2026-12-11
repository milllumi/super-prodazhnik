const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+'/'))throw Error();
 res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{
 for(const [role,width] of [['seller',390],['manager',320],['tm',390],['tm',1440]]){
  const c=await b.newContext({viewport:{width,height:844},reducedMotion:'reduce',serviceWorkers:'block'});await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  const enter=async role=>{
   await p.locator('#btnIntranet').click();await p.locator('[data-demo="'+role+'"]').click();
   await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  };
  await enter(role);
  const focusIs=s=>p.evaluate(s=>document.activeElement?.matches(s),s);
  const forceExpiry=()=>p.evaluate(()=>{
   const original=api;api=(req,opt)=>{if(req.action==='data'){api=original;return Promise.resolve({error:'auth'});}return original(req,opt);};void load(true);
  });
  const shell=await p.evaluate(()=>!!document.querySelector('#app').closest('[inert]'));
  assert.ok(shell,'mandatory news makes app behind it inert');
  const g=p.locator('#newsGate');await g.waitFor();
  assert.ok(await focusIs('#newsGate h1'));
  await p.keyboard.press('Escape');
  assert.equal(await g.count(),1,'Escape cannot bypass mandatory acknowledgement');
  const unread=g.locator('[data-read]:enabled');
  assert.ok(await unread.count());
  await unread.first().focus();
  await p.keyboard.press('Shift+Tab');
  assert.ok(await p.evaluate(()=>document.activeElement===Array.from(document.querySelectorAll('#newsGate button:not(:disabled)')).at(-1)));
  await p.keyboard.press('Tab');
  assert.ok(await p.evaluate(()=>document.activeElement===document.querySelector('#newsGate button:not(:disabled)')));
  while(await unread.count()){
   await unread.first().focus();await p.keyboard.press('Enter');
   assert.ok(await focusIs('#newsGate button:enabled'),'news focus advances after an acknowledgement');
  }
  assert.ok(await focusIs('#ngGo'));
  await p.keyboard.press('Enter');await g.waitFor({state:'detached'});
  assert.ok(await focusIs('#workMain, #workMain h1, #workMain h2'));
  assert.equal(await p.locator('#app').evaluate(el=>!!el.closest('[inert]')),false);
  if(width<900){
   const more=p.locator('#mnav [data-mt="__more"]');
   await more.focus();await p.keyboard.press('Enter');await p.locator('#msheet.open').waitFor();
   assert.ok(await focusIs('#msheet .ms-t'));
   assert.equal(await more.getAttribute('aria-expanded'),'true');
   assert.ok(await p.locator('#workMain').evaluate(el=>!!el.closest('[inert]')));
   const tiles=p.locator('#msheet .ms-t'), close=p.locator('[data-ms-close]');
   // An interrupted or secondary-pointer gesture must not dismiss the sheet.
   const gesture=await p.evaluate(()=>{
     const h=document.querySelector('#msheet .ms-h'),panel=h.closest('.ms-p');
     const send=(type,id,y,primary=true,button=0)=>h.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:id,clientY:y,isPrimary:primary,button,pointerType:'touch'}));
     send('pointerdown',7,20);send('pointermove',7,150);
     const dragged=panel.style.transform==='translateY(130px)';
     send('pointercancel',7,150);const cancelled=MN_OPEN&&panel.style.transform==='';
     send('pointerdown',8,20);send('pointermove',9,150,false);send('pointerup',9,150,false);
     const isolated=MN_OPEN&&panel.style.transform==='';
     send('pointermove',8,130);send('lostpointercapture',8,130);
     const lost=MN_OPEN&&panel.style.transform==='';
     return {dragged,cancelled,isolated,lost};
   });
   assert.deepEqual(gesture,{dragged:true,cancelled:true,isolated:true,lost:true});
   assert.ok(await p.locator('#workMain').evaluate(el=>!!el.closest('[inert]')));
   assert.equal(await more.getAttribute('aria-expanded'),'true');
   await close.focus();await p.keyboard.press('Shift+Tab');
   assert.ok(await tiles.last().evaluate(e=>e===document.activeElement));
   await p.keyboard.press('Tab');assert.ok(await focusIs('[data-ms-close]'));
   await p.keyboard.press('Escape');await p.locator('#msheet').waitFor({state:'hidden'});
   assert.ok(await focusIs('#mnav [data-mt="__more"]'));
   await p.keyboard.press('Enter');await p.locator('#msheet.open').waitFor();
   const target=tiles.last(), route=await target.getAttribute('data-mt');await target.focus();await p.keyboard.press('Enter');await p.locator('#msheet').waitFor({state:'hidden'});
   assert.equal(await p.locator('#wrap').getAttribute('data-tab'),route.replace(/^g_/,''));
   assert.ok(await focusIs('#workMain, #workMain h1, #workMain h2'));
   assert.equal(await more.getAttribute('aria-expanded'),'false');
   await more.focus();await p.evaluate(()=>mnavBuild(tabsFor(ROLE,DATA),ROLE));
   assert.ok(await focusIs('#mnav [data-mt="__more"]'),'navigation rebuild retains focused control');
   const stable=await p.evaluate(async()=>{
     const nav=document.querySelector('#mnav');let changes=0;
     const observer=new MutationObserver(records=>{changes+=records.length;});
     observer.observe(nav,{subtree:true,attributes:true,attributeFilter:['aria-current','class']});
     try{mnavSync(WRAP.dataset.tab);mnavSync(WRAP.dataset.tab);await new Promise(r=>setTimeout(r,0));return changes;}
     finally{observer.disconnect();}
   });
   assert.equal(stable,0,'same-route synchronization does not rewrite navigation state');
  }
  for(const [label,trigger,panel,close] of [['theme','#btnTheme','#themePanel','#thX'],['bell','#btnBell','#notifPanel','#ntX']]){
   const btn=p.locator(trigger);if(!await btn.isVisible())continue;
   await btn.focus();await p.keyboard.press('Enter');await p.locator(panel).waitFor();
   assert.ok(await focusIs(close),label+' takes focus on open');
   assert.equal(await btn.getAttribute('aria-expanded'),'true');
   if(role==='tm'&&label==='bell'){
    await p.locator('[data-ntg=news]').focus();await p.keyboard.press('Enter');
    assert.ok(await focusIs('[data-ntg=news]'),'notification redraw keeps focus');
   }
   await p.keyboard.press('Escape');await p.locator(panel).waitFor({state:'hidden'});
   assert.ok(await focusIs(trigger),label+' returns focus on close');
   assert.equal(await btn.getAttribute('aria-expanded'),'false');
  }
  if(width<900){
   await p.locator('#mnav [data-mt="__more"]').click();await p.locator('#msheet.open').waitFor();
  }else{
   await p.locator('#btnTheme').click();await p.locator('#themePanel').waitFor();
  }
  await forceExpiry();
  await p.locator('#login').waitFor();
  await p.waitForFunction(()=>document.activeElement?.id==='inLogin');
  assert.match(await p.locator('#loginErr').innerText(),/Сессия истекла/);
  assert.equal(await p.locator('#msheet').evaluate(e=>e.hidden&&!e.classList.contains('open')&&!e.childElementCount),true);
  assert.equal(await p.locator('body').evaluate(e=>e.classList.contains('ms-lock')),false);
  assert.equal(await p.locator('html').evaluate(e=>e.classList.contains('ngate-on')),false);
  assert.equal(await p.locator('#app').evaluate(el=>!!el.closest('[inert]')),false);
  for(const id of ['#themePanel','#notifPanel'])assert.equal(await p.locator(id).isVisible(),false);
  if(await p.locator('#thWho').count())assert.equal(await p.locator('#thWho').textContent(),'');
  if(width===390&&role==='seller'){
   await enter('manager');
   assert.equal(await p.locator('#msheet').isVisible(),false,'new role does not inherit last account’s sheet');
   assert.equal(await p.locator('#mnav [data-mt="__more"]').getAttribute('aria-expanded'),'false');
   // Demo news acknowledgements are persisted across roles; add one synthetic new entry.
   await p.evaluate(async()=>{
    const original=api;
    api=(req,opt)=>req.action==='news_list'?Promise.resolve({items:[{id:'fresh-shell-test',status:'опубликовано',must:true,read:false,title:'Новая тестовая новость',text:'Проверьте фокус',author:'ТМ',date:'07.12.2026'}]}):original(req,opt);
    resetNewsGate();NEWS_REQ=null;NEWS_T=0;NEWS=null;
    try{await newsGate();}finally{api=original;}
   });
   await p.locator('#newsGate').waitFor();await forceExpiry();await p.locator('#login').waitFor();
   assert.equal(await p.locator('#newsGate').count(),0);
   assert.equal(await p.locator('#app').evaluate(el=>!!el.closest('[inert]')),false);
   assert.equal(await p.locator('#login').evaluate(el=>!!el.closest('[inert]')),false);
   await p.waitForFunction(()=>document.activeElement?.id==='inLogin');
  }
  assert.deepEqual(error,[]);
  console.log('PASS',role,width,'required news trap, shell menus, popover and session focus');
  await c.close();
 }
 }finally{await b.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
