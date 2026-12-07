const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const tokens={classic:[13,999,1,16],pixel:[24,8,1,20],style:[12,10,1,12],comic:[5,5,2,6]};
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+'/'))throw Error();
 res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {}),args:['--no-sandbox']});
 try{
 for(const [width,scheme,preset] of [[1440,'light','classic'],[390,'dark','classic'],[1440,'dark','pixel'],[390,'light','pixel'],[1440,'light','style'],[390,'dark','style'],[1440,'dark','comic'],[390,'light','comic']]){
  const c=await b.newContext({viewport:{width,height:900},colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block'});await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="tm"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.locator('#btnTheme').click();await p.locator('#themePanel [data-pre="'+preset+'"]').click();await p.locator('#thX').click();
  const nav=async k=>{
   if(width>=900){await p.locator('#tabseg [data-tab="'+k+'"]').click();return;}
   const direct=p.locator('#mnav [data-mt="'+k+'"]');
   if(await direct.count()){await direct.click();return;}
   await p.locator('#mnav [data-mt="__more"]').click();await p.locator('#msheet [data-mt="'+k+'"]').click();
  };
  const measure=el=>el.evaluate(n=>{
    const css=getComputedStyle(n);
    return {radius:parseInt(css.borderTopLeftRadius),border:parseInt(css.borderTopWidth),shadow:css.boxShadow,image:css.backgroundImage,fill:css.backgroundColor,
      control:css.getPropertyValue('--ct-active-control').trim(),color:css.color,outline:parseInt(css.outlineWidth),bgRule:css.getPropertyValue('--ct-bg').trim()};
  });
  const [action,chip,border,menu]=tokens[preset];
  await nav('days');
  const label=p.locator('#m-days .dd-b').filter({hasText:'Направление'});
  await label.waitFor();await label.click();assert.equal(await label.getAttribute('aria-expanded'),'true');
  const popup=label.locator('xpath=..').locator('.dd-pop'), current=popup.getByRole('option',{selected:true}), next=popup.getByRole('option',{selected:false}).first();
  const menuCss=await measure(popup), currentCss=await measure(current), nextCss=await measure(next);
  assert.equal(menuCss.radius,menu);assert.equal(menuCss.border,border);assert.match(menuCss.fill,/^rgb\(/);
  assert.equal(nextCss.control,'styled');assert.equal(nextCss.radius,chip);
  assert.equal(currentCss.control,'styled');assert.equal(currentCss.radius,chip);
  assert.notDeepEqual([currentCss.fill,currentCss.image],[nextCss.fill,nextCss.image]);
  assert.equal((await measure(label)).radius,action);
  const labelAfter=await next.innerText();
  await next.click();await label.waitFor();assert.equal(await label.getAttribute('aria-expanded'),'false');
  assert.match(await label.innerText(),new RegExp(labelAfter.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
  await label.click();await p.keyboard.press('Tab');
  assert.equal(await p.locator('.dd-pop .dd-o:focus-visible').count(),1);
  assert.equal((await measure(p.locator('.dd-pop .dd-o:focus-visible'))).outline,2);
  await p.keyboard.press('Escape');assert.equal(await label.getAttribute('aria-expanded'),'false');
  if(width<900){
   await p.locator('#mnav [data-mt="__more"]').click();
   const sheet=p.locator('#msheet .ms-p');await sheet.waitFor();
   assert.equal((await measure(sheet)).radius,menu);
   const tile=sheet.locator('.ms-t').first();
   assert.equal((await measure(tile)).radius,action);assert.equal((await measure(tile)).control,'styled');
   await p.keyboard.press('Escape');await p.locator('#msheet').waitFor({state:'hidden'});
  }
  await p.locator('#btnTheme').click();await p.locator('#themeLayout').check();await p.locator('#thX').click();
  await nav('vmr');
  const util=p.locator('#vmrUtility');
  if(await util.isVisible()){
   await util.locator('summary').click();
   const group=util.locator(':scope > div'), item=group.getByRole('button',{name:'Поиск отчётов'});
   assert.equal((await measure(group)).radius,menu);
   assert.equal((await measure(item)).radius,chip);
   await item.focus();await p.keyboard.press('Escape');assert.equal(await util.evaluate(x=>x.open),false);
  }
  await p.locator('#anVmr [data-vmr-filters]').click();
  const field=p.locator('#vmrFilters select[name="m"]');await field.waitFor();
  assert.ok(await field.locator('option').count()>1);
  await field.selectOption({index:1});
  assert.notEqual(await field.inputValue(),'all');
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),true);
  assert.deepEqual(error,[]);
  console.log('PASS',width,scheme,preset,'actual dropdown, themed active item + focus, sheet, native select');
  await c.close();
 }
 }finally{await b.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
