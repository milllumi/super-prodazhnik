const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=process.argv[2]?path.resolve(process.argv[2]):path.resolve(__dirname,'..');
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+'/'))throw Error();
 res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {}),args:['--no-sandbox']});
 try{
 await Promise.all([[390,'dark','seller'],[1440,'light','seller'],[390,'light','manager'],[1440,'dark','tm']].map(async([width,scheme,role])=>{
  const c=await b.newContext({viewport:{width,height:900},colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block'});await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),error=[],bad=[]; p.on('pageerror',e=>error.push(e.message));p.on('response',x=>{if(x.url().startsWith(origin)&&x.status()>=400)bad.push(x.url());});
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="'+role+'"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.locator('#btnTheme').click();await p.locator('#themeLayout').check();await p.locator('#thX').click();
  if(role==='seller'){
   if(width>=1024)await p.locator('#attachSellerNav [data-attach-nav=rating]').click();
   else {await p.locator('#mnav [data-mt=__more]').click();await p.locator('#msheet [data-mt=rating]').click();}
   assert.equal(await p.locator('#wrap').getAttribute('data-tab'),'rating');
   assert.ok(await p.locator('#ratingCard .rating-avatar').count()>0);
   assert.equal(await p.locator('#mainc').isVisible(),false);
  }
  async function editor(){
   if(!await p.locator('#themePanel').isVisible())await p.locator('#btnTheme').click();
   await p.locator('#avatarOpen').click();
   await p.locator('#profileAvatarDialog').waitFor();
   await p.locator('#profileAvatarDialog [data-av-choose]:enabled').waitFor();
  }
  await editor();
  const dlg=p.locator('#profileAvatarDialog'), pick=dlg.locator('[data-av-target]');
  if(role==='tm'){await pick.waitFor();const opts=await pick.locator('option').allTextContents();assert.ok(opts.some(x=>x.includes('Иванов')));const k=await pick.locator('option').filter({hasText:/^Иванов Демо · ПТТ$/}).getAttribute('value');await pick.selectOption(k);await dlg.locator('[data-av-choose]:enabled').waitFor();}
  else assert.equal(await pick.isVisible(),false);
  const buffer=Buffer.from(await p.evaluate(()=>{
   const c=document.createElement('canvas');c.width=240;c.height=200;
   const g=c.getContext('2d');g.fillStyle='#3875ef';g.fillRect(0,0,240,200);g.fillStyle='#ffe032';g.fillRect(48,50,91,92);
   return c.toDataURL('image/png').split(',')[1];
  }),'base64');
  await dlg.locator('[data-av-file]').setInputFiles({name:'portrait.png',mimeType:'image/png',buffer});
  await dlg.locator('[data-av-save]:enabled').waitFor();
  const src=await dlg.locator('[data-av-photo]').getAttribute('src');assert.ok(src.startsWith('data:image/jpeg;base64,'));
  assert.ok(src.split(',')[1].length<=32768);
  assert.equal(await dlg.locator('[data-av-photo]').evaluate(i=>i.naturalWidth),160);
  await dlg.locator('[data-av-save]:enabled').click();
  if(role==='tm'){await dlg.getByText('Аватарка сохранена.').waitFor();}
  else{await dlg.waitFor({state:'detached'});await p.locator('#profileAvatarToast').getByText('Аватарка сохранена.').waitFor();await editor();}
  if(role==='seller'){
   await p.locator('#ratingCard .rlist li.me .rating-avatar.has-photo img').waitFor();
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1));
  }
  await dlg.locator('[data-av-delete]').click();
  await dlg.getByText('Аватарка удалена.').waitFor();
  assert.equal(await dlg.locator('[data-av-photo]').isVisible(),false);
  if(role==='seller')await p.locator('#ratingCard .rlist li.me .rating-avatar img').waitFor({state:'detached'});
  assert.equal(await p.evaluate(()=>Object.values(localStorage).some(v=>typeof v==='string'&&v.includes('data:image/jpeg;base64,'))),false);
  await p.keyboard.press('Escape');
  await dlg.waitFor({state:'detached'});
  assert.deepEqual(error,[]);assert.deepEqual(bad,[]);
  console.log('PASS',width,scheme,role,'eligibility, preprocessing, save, initials/photo, delete without localStorage');
  await c.close();
 }));
 }finally{await b.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
