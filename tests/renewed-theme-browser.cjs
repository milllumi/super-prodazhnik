const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
(async()=>{
const s=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'), f=path.join(root,u.pathname==='/'?'index.html':u.pathname), ext=path.extname(f);
 if(!f.startsWith(root+'/'))throw Error('wrong path');
 res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png'}[ext]||'application/octet-stream');res.end(await fs.readFile(f));
}catch{res.statusCode=404;res.end();}});
await new Promise(r=>s.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+s.address().port;
const b=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {}),args:['--no-sandbox']});
try {
 await Promise.all([[320,'seller','dark'],[390,'manager','light'],[1440,'tm','dark'],[1440,'seller','light']].map(async([width,role,colorScheme])=>{
 const ctx=await b.newContext({viewport:{width,height:900},colorScheme,reducedMotion:'reduce',serviceWorkers:'block'});
 await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 await ctx.addInitScript(()=>localStorage.setItem('ny','0'));
 const p=await ctx.newPage();p.setDefaultTimeout(7500);let errors=[];const badReq=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('ERR_FAILED'))console.log('console',width,role,m.text());});
 p.on('response',x=>{if(x.url().startsWith(origin)&&x.status()>=400)badReq.push(x.url());});
 await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
 await p.locator('#btnIntranet').click();await p.locator('[data-demo="'+role+'"]').click();
 const gate=async()=>{await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}};
 await gate();
 const pick=async n=>{if(!await p.locator('#themePanel').isVisible())await p.locator('#btnTheme').click();await p.locator('#themePanel [data-pre="'+n+'"]').click();await p.locator('#thX').click();};
 const layout=async on=>{if(!await p.locator('#themePanel').isVisible())await p.locator('#btnTheme').click();await p.locator('#themeLayout').setChecked(on);await p.locator('#thX').click();};
 const palette=()=>p.locator('html').evaluate(el=>({bg:getComputedStyle(el).getPropertyValue('--bg').trim(),blue:getComputedStyle(el).getPropertyValue('--blue').trim(),pre:el.dataset.pre,ios:el.dataset.ios||null}));
 const legacy=async()=>{
  assert.equal(await p.locator('html').getAttribute('data-design'),null);
  assert.ok(await p.locator('[data-renewed-style]').evaluateAll(ar=>ar.length>=3&&ar.every(l=>l.media==='not all')));
  assert.equal(await p.locator('#mnav [data-mt="__tasks"]').count(),0);
  // The pre-existing TM month dashboard includes its risk focus in both layouts.
   const tmFocus=role==='tm';
   assert.equal(await p.locator('.home-focus').count(),tmFocus?1:0);
   assert.equal(await p.locator('#m-results .tp-month .home-focus[data-home="tm"]').count(),tmFocus?1:0);
 };
 await legacy();
 await p.evaluate(()=>setTab('vmr'));
 await p.locator('#anVmr .vmr-toolbar').waitFor();
 assert.equal(await p.locator('#anVmr .vmr-report-title').count(),0);
 const original=await palette();
 await layout(true);
 assert.deepEqual(await palette(),original);
 await p.locator('#anVmr .vmr-report-title').waitFor();
 assert.equal(await p.locator('html').getAttribute('data-design'),'renewed');
 assert.ok(await p.locator('[data-renewed-style]').evaluateAll(ar=>ar.length>=3&&ar.every(l=>l.media==='all')));
 assert.equal(await p.locator('#mnav [data-mt="__tasks"]').count(),role==='seller'?0:1);
 assert.ok(await p.locator('.home-focus').count()>0);
 assert.equal(await p.locator('#vmrCrumb').getAttribute('hidden'),null);
 assert.ok((await p.locator('#anVmr').textContent()).includes('80%'));
 await p.locator('#btnTheme').click();await p.locator('#thSchemeSelect').selectOption(colorScheme==='dark'?'light':'dark');
 assert.equal(await p.locator('html').getAttribute('data-theme'),colorScheme==='dark'?'light':'dark');
 assert.equal(await p.locator('html').evaluate(el=>getComputedStyle(el).getPropertyValue('--bg').trim()),colorScheme==='dark'?'#f5f5f7':'#000');
 assert.equal(await p.locator('#themeCompareOpen').count(),0);
 if(await p.locator('#themePanel').isVisible())await p.locator('#thX').click();
 await p.evaluate(()=>{if(ROLE==='manager')setTab('dayres');else setTab('main');});
 if(role!=='seller'){await p.locator('.dy-heading').waitFor();assert.ok(await p.locator('#m-dayres').getByRole('heading',{name:'Итоги дня'}).isVisible());}
 await p.evaluate(()=>tasksOpen());
 await p.getByRole('heading',{name:'Только телефон в чеке'}).waitFor();
 await p.keyboard.press('Escape');
 if(role==='tm' && !(process.env.SKIP_DL)){
  await p.evaluate(()=>setTab('dl'));await p.locator('#m-dl [data-dlv="bonus"]').click();
  await p.locator('#dlBody .bnc').first().waitFor();
  await p.locator('#m-dl .rdl-head').waitFor();
  assert.deepEqual(await p.locator('#dlBody > [role=region]').evaluateAll(els=>els.map(e=>e.id.split('-').at(-1))),['summary','protection','employees','weeks','groups']);
 }
 await p.reload({waitUntil:'domcontentloaded'});await gate();
 assert.equal(await p.locator('html').getAttribute('data-pre'),'classic');
 assert.equal(await p.locator('html').getAttribute('data-theme'),colorScheme==='dark'?'light':'dark');
 assert.equal(await p.locator('html').evaluate(el=>getComputedStyle(el).getPropertyValue('--bg').trim()),colorScheme==='dark'?'#f5f5f7':'#000');
 await pick('pixel');
 assert.equal(await p.locator('html').getAttribute('data-pre'),'pixel');
 assert.equal(await p.locator('html').getAttribute('data-design'),'renewed');
 if(role!=='seller'){await p.evaluate(()=>setTab('forecast'));await p.locator('#anRisk .an-risk').waitFor();}
 for(const preset of ['style','comic','classic','pixel']){
   await pick(preset);
   assert.equal(await p.locator('html').getAttribute('data-pre'),preset);
   assert.equal(await p.locator('html').getAttribute('data-design'),'renewed');
   if(role!=='seller')assert.ok(await p.locator('#anRisk .ar-totals').isVisible());
 }
 await layout(false);
 if(role!=='seller')assert.ok(await p.locator('#anRisk .an-risk').isVisible());
 assert.equal(await p.locator('html').getAttribute('data-pre'),'pixel');
 assert.equal(await p.locator('html').getAttribute('data-theme'),null);
 await legacy();
 await p.reload({waitUntil:'domcontentloaded'});await gate();await legacy();
 await p.evaluate(()=>tasksOpen());
 assert.equal(await p.locator('#tasksModal .tk-eyebrow').count(),0);
 if(role==='seller')await p.getByRole('dialog',{name:'История ручных замеров'}).waitFor();
 else assert.ok(await p.locator('#tasksModal [data-tk="vmr"]').getAttribute('aria-pressed')==='true');
 await p.keyboard.press('Escape');
 assert.equal(await p.locator('#tasksModal').count(),0);
 if(role!=='seller'){await p.evaluate(()=>setTab('dayres'));assert.equal(await p.locator('.dy-heading').count(),0);assert.ok(await p.locator('#m-dayres .dr-t2').count()>0);}
 if(role==='seller'&&width===320){assert.equal(await p.locator('#btnTasks').isVisible(),false);assert.ok(await p.locator('#mnav [data-mt=rating]').isVisible());}
 assert.deepEqual(badReq,[]);assert.deepEqual(errors,[]);
 console.log('PASS',width,role,colorScheme);await ctx.close();
 }));
}finally{await b.close();await new Promise(r=>s.close(r));}
})().catch(e=>{console.error(e);process.exit(1)});
