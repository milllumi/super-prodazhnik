const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=process.argv[2]?path.resolve(process.argv[2]):path.resolve(__dirname,'..');
const expected={
 classic:{action:'13px',chip:'999px',field:'10px',border:'1px',shadow:true,gradient:true},
 pixel:{action:'24px',chip:'8px',field:'14px',border:'1px',shadow:false,gradient:false},
 style:{action:'12px',chip:'10px',field:'12px',border:'1px',shadow:false,gradient:false},
 comic:{action:'5px',chip:'5px',field:'5px',border:'2px',shadow:true,gradient:false},
};
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+'/'))throw Error();
 res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {}),args:['--no-sandbox']});
 const fixtures=[[500,'light','classic','seller'],[1440,'dark','classic','tm'],[485,'dark','pixel','seller'],[1440,'light','pixel','tm'],
  [390,'dark','style','seller'],[1440,'light','style','tm'],[320,'light','comic','seller'],[1440,'dark','comic','tm']];
 if(process.env.THEME)fixtures.splice(0,fixtures.length,...fixtures.filter(x=>x[2]===process.env.THEME));
 async function run([width,scheme,preset,role]){
  const c=await b.newContext({viewport:{width,height:900},colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block'});await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),error=[],bad=[]; p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));p.on('response',x=>{if(x.url().startsWith(origin)&&x.status()>=400)bad.push(x.url());});
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="'+role+'"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  const style=el=>el.evaluate(n=>{
    const css=getComputedStyle(n), rect=n.getBoundingClientRect();
    return {radius:css.borderTopLeftRadius,border:css.borderTopWidth,shadow:css.boxShadow,image:css.backgroundImage,fill:css.backgroundColor,
      control:css.getPropertyValue('--ct-active-control').trim(),color:css.color,outline:css.outlineWidth,h:rect.height,bgRule:css.getPropertyValue('--ct-bg').trim(),fieldRule:css.getPropertyValue('--ct-field-r').trim()};
  });
  const expect=expected[preset], skin=(v,kind)=>(assert.equal(v.radius,expect[kind],preset+' '+kind),assert.equal(v.border,expect.border,preset+' border'));
  const click=async selector=>p.locator(selector).click();
  const headerFit=async label=>{
   const range=await p.evaluate(()=>{const d=document.documentElement;
    return {vw:d.clientWidth, rects:[...document.querySelectorAll('#app .top-in button.icon-btn')].filter(el=>el.getClientRects().length).map(el=>[el.id,el.getBoundingClientRect().left,el.getBoundingClientRect().right])};});
   assert.ok(range.rects.some(x=>x[0]==='btnTheme'),label+' theme visible');
   for(const [id,left,right] of range.rects){assert.ok(left>=0&&right<=range.vw+1,label+' '+id+' ['+left+','+right+'] fits '+range.vw);}
  };
  if(width<700)await headerFit('initial');
  await click('#btnTheme');await click('#themePanel [data-pre="'+preset+'"]');
  assert.equal(await p.locator('html').getAttribute('data-pre'),preset);
  let avatar=await style(p.locator('#avatarOpen'));
  skin(avatar,'action'); assert.equal(avatar.shadow!=='none',expect.shadow);assert.equal(avatar.image.includes('gradient'),expect.gradient);
  assert.ok(avatar.h>=44&&avatar.control==='styled');
  const presetButton=p.locator('#themePanel [data-pre="'+preset+'"]');assert.equal(await presetButton.getAttribute('aria-pressed'),'true');
  const inactive=p.locator('#themePanel [data-pre]').filter({hasNot:p.locator('[aria-pressed=true]')});
  assert.notEqual((await style(p.locator('#themePanel [data-pre][aria-pressed=false]').first())).bgRule,(await style(presetButton)).bgRule);
  if(preset==='classic' && role==='seller'){
   assert.equal(await p.locator('html').getAttribute('data-design'),null);
   await click('#avatarOpen');
   const noAddon=p.locator('#profileAvatarDialog');
   await noAddon.locator('[data-av-choose]:enabled').waitFor();
   skin(await style(noAddon.locator('[data-av-choose]')),'action');
   const x=noAddon.locator('[data-av-close]');await x.waitFor();
   assert.equal(await x.evaluate(el=>Math.round(el.getBoundingClientRect().width)),44);
   await x.click();
   if(!await p.locator('#themePanel').isVisible())await click('#btnTheme');
  }
  const toggle=p.locator('#themeLayout');await toggle.check();assert.equal(await p.locator('html').getAttribute('data-design'),'renewed');
  skin(await style(p.locator('#thSchemeSelect')),'field');
  await click('#avatarOpen');
  const dlg=p.locator('#profileAvatarDialog');await dlg.waitFor();
  await dlg.locator('[data-av-choose]:enabled').waitFor();
  const s=dlg.locator('[data-av-save]');assert.equal(await s.isVisible(),false);
  skin(await style(dlg.locator('[data-av-choose]')),'action');
  if(role==='tm'){const target=dlg.locator('[data-av-target]');await target.waitFor();skin(await style(target),'field');}
  await click('#profileAvatarDialog [data-av-close]');await dlg.waitFor({state:'hidden'});
  if(await p.locator('#themePanel').isVisible())await click('#thX');
  if(width<700)await headerFit('addon/seller home');
  const route=async id=>{await p.evaluate(k=>setTab(k),id);assert.equal(await p.locator('#wrap').getAttribute('data-tab'),id);};

  if(role==='seller'){
   await route('point');const tabs=p.locator('.salon2-tab');await tabs.first().waitFor();
   skin(await style(tabs.first()),'chip');await tabs.nth(1).click();assert.equal(await tabs.nth(1).getAttribute('aria-selected'),'true');
   await route('bonus');await p.locator('#sb-jump-days').waitFor();await click('#sb-jump-days');
   skin(await style(p.locator('#sb-mode-list')),'chip');await click('#sb-mode-list');assert.equal(await p.locator('#sb-mode-list').getAttribute('aria-pressed'),'true');await click('#sb-mode-chart');
   const chart=p.locator('#sb-chart-days button').first();assert.equal((await style(chart)).control,'');await chart.click();
   await route('rating'); const own=p.locator('#ratingCard [data-rating-own]');await own.waitFor();skin(await style(own),'action');
   if(width<700)skin(await style(p.locator('#rrType')),'field');
   const row=p.locator('#ratingOwnRow');assert.equal((await style(row)).control,'');
   await own.click();assert.equal(await row.evaluate(el=>el===document.activeElement),true);
   await route('attach');await p.locator('[data-att-filter-open]').waitFor();await click('[data-att-filter-open]');
   const att=p.locator('[data-att-filter-dialog]');await att.waitFor();skin(await style(att.locator('button[type=submit]')),'action');skin(await style(att.locator('select').first()),'field');await click('[data-att-filter-close]');
  }else{
   // Forecast is a retained legacy entry point to Analytics / Monthly risks.
   await p.evaluate(()=>setTab('forecast'));
   assert.equal(await p.locator('#wrap').getAttribute('data-tab'),'analytics');
   assert.equal(await p.locator('#an4-tab-risk').getAttribute('aria-selected'),'true');
   const filter=p.locator('#anRisk select[data-ar-state]');await filter.waitFor();
   skin(await style(filter),'field');await filter.selectOption('none');assert.equal(await filter.inputValue(),'none');
   await filter.focus();await p.keyboard.press('Tab');await p.keyboard.press('Shift+Tab');assert.equal((await style(filter)).outline,'2px');
   await route('dayres');const day=p.locator('[data-dy-export]');await day.waitFor();skin(await style(day),'action');await day.click();
   await p.locator('#dyExport').waitFor();skin(await style(p.locator('#dyExport [data-dy-as]').first()),'action');await p.keyboard.press('Escape');
   await route('dl');const dl=p.locator('#m-dl [data-dlv=bonus]');await dl.waitFor();skin(await style(dl),'chip');await dl.click();assert.equal(await dl.getAttribute('aria-selected'),'true');
   await route('vmr');const vmr=p.locator('[data-vmr-filters]');await vmr.waitFor();skin(await style(vmr),'action');await vmr.click();
   await p.locator('#vmrFilters').waitFor();await click('#vmrFilters [data-vmr-dismiss]');
   await route('receiptquality');const reload=p.locator('#m-receiptquality button.chipb').first();await reload.waitFor();skin(await style(reload),'action');
  }
  if(role==='seller'){
   assert.equal(await p.locator('#btnTasks').isVisible(),false);
   await route('vmr');await p.locator('#vmrHistory').click();
   await p.getByRole('dialog',{name:'История ручных замеров'}).waitFor();
   assert.equal(await p.locator('#tasksModal .tk-tab').count(),0);
   await p.keyboard.press('Escape');
  }else{
   await p.evaluate(()=>tasksOpen());const tasks=p.locator('#tasksModal .tk-tab');await tasks.first().waitFor();
   skin(await style(tasks.first()),'chip');const pressed=p.locator('#tasksModal .tk-tab[aria-pressed=true]');assert.equal(await pressed.count(),1);
   assert.ok((await style(pressed)).h>=39);await p.keyboard.press('Escape');
  }
  assert.deepEqual(error,[]);assert.deepEqual(bad,[]);
  console.log('PASS',width,scheme,preset,role);
  await c.close();
 }
 try{for(let i=0;i<fixtures.length;i+=4)await Promise.all(fixtures.slice(i,i+4).map(run));}
 finally{await b.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1);});
