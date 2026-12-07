const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'), sizes=[1440,320], presets=['classic','pixel','style','comic'];
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
  const pathname=new URL(req.url,'http://127.0.0.1').pathname;
  const f=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));if(!f.startsWith(root+'/'))throw Error();
  res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));
 }catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{}),args:['--no-sandbox']});
 try{
 for(const width of sizes)for(const scheme of ['light','dark']){
  const ctx=await browser.newContext({viewport:{width,height:960},colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block'});
  await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await ctx.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await ctx.newPage();p.setDefaultTimeout(7500);const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="tm"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.evaluate(()=>{window.accessRequests=[];const raw=api;api=(req,opts)=>{
   if(req.action==='grants_get')return Promise.resolve({ok:true,people:[{name:'Демо Анна',role:'РТТ',key:'test-rtt'}],grants:[],now:new Date().toISOString()});
   if(req.action==='grants_set'){window.accessRequests.push(req);return Promise.resolve({error:'unexpected'});}
   return raw(req,opts);
  };});
  for(const preset of presets){
   await p.locator('#btnTheme').click();await p.locator('#themePanel [data-pre="'+preset+'"]').click();
   if(!await p.locator('#themeLayout').isChecked())await p.locator('#themeLayout').check();
   await p.locator('#thSchemeSelect').selectOption(scheme);
   await p.locator('#thX').click();
   await p.evaluate(()=>{setTab('access');document.documentElement.dataset.ny='1';document.documentElement.classList.add('ny-hand');});
   const card=p.locator('section[aria-labelledby=grcIssueTitle]'), submit=card.locator('#grGo');
   await card.waitFor();
   assert.equal(await p.locator('html').getAttribute('data-pre'),preset);
   assert.equal(await p.locator('html').getAttribute('data-theme'),scheme);
   await card.locator('#grWho').selectOption('test-rtt');
   const duration=card.locator('[data-grd="3"]');await duration.click();
   assert.equal(await duration.getAttribute('aria-pressed'),'true');
   await card.locator('[data-grd="0"]').click();
   await card.locator('#grDate').waitFor();
   await duration.click();await card.locator('#grDate').waitFor({state:'hidden'});
   const flags=card.getByRole('checkbox');assert.equal(await flags.count(),7);
   const report=card.getByRole('checkbox',{name:'Отчёты',exact:true});await report.focus();await p.keyboard.press('Space');assert.ok(await report.isChecked());
   const info=await card.evaluate(el=>{
    const rect=el.getBoundingClientRect();
    const flags=[...el.querySelectorAll('input[type=checkbox]')].map(i=>{
     const row=i.closest('label'), box=i.getBoundingClientRect(), contents=document.createRange(), css=getComputedStyle(i);
     contents.selectNodeContents(row.lastChild);
     return {w:box.width,h:box.height,appearance:css.appearance,pseudo:getComputedStyle(i,'::after').content,right:box.right,text:contents.getBoundingClientRect().left,target:row.getBoundingClientRect().height,outline:css.outlineWidth};
    });
    const buttons=[...el.querySelectorAll('.grc-form button')].map(b=>{const r=b.getBoundingClientRect();return {height:r.height,fit:r.left>=rect.left&&r.right<=rect.right, cursor:getComputedStyle(b).cursor};});
    const label=getComputedStyle(el.querySelector('.grc-check')).cursor;
    return {flags,buttons,label,seasonal:getComputedStyle(document.body).cursor,vw:innerWidth,scroll:document.documentElement.scrollWidth};
   });
   for(const flag of info.flags){assert.equal(flag.appearance,'auto');assert.equal(flag.pseudo,'none');assert.equal(flag.w,18);assert.equal(flag.h,18);assert.ok(flag.right+6<=flag.text);assert.ok(flag.target>=44);}
   assert.equal(info.flags[0].outline,'2px');
   assert.ok(info.buttons.every(x=>x.height>=44&&x.fit&&x.cursor==='pointer'),JSON.stringify(info.buttons));
   assert.equal(info.label,'pointer');
   assert.ok(info.seasonal.includes('data:image/svg+xml'),'seasonal cursor retained outside Access');
   assert.ok(info.scroll<=info.vw+1);
   await card.locator('.grc-check').last().click();assert.ok(await flags.last().isChecked());
   if(process.env.SHOTS&&preset==='style'&&((width===1440&&scheme==='light')||(width===320&&scheme==='dark'))){
    const mark=await p.addStyleTag({content:'body.isdemo::after{display:none!important}'});
    await card.screenshot({path:path.join(process.env.SHOTS,width===1440?'Доступы-ПК.png':'Доступы-телефон.png')});
    await mark.evaluate(x=>x.remove());
   }
   await submit.click();await p.getByRole('dialog',{name:'Проверить доступ'}).waitFor();
   await p.keyboard.press('Escape');
   assert.ok(await submit.evaluate(x=>x===document.activeElement));
   assert.deepEqual(await p.evaluate(()=>window.accessRequests),[]);
   // Refresh the pane (does not issue or revoke anything) for the next theme.
   await p.evaluate(()=>setTab('auth'));
   console.log('PASS',width,scheme,preset,'native checkboxes, keyboard, 44px targets, pointer, date, confirmation and no writes');
  }
  assert.deepEqual(errors,[]);await ctx.close();
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
