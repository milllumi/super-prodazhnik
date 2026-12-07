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
 for(const [width,scheme,theme] of [[320,'dark','classic'],[390,'light','pixel'],[1440,'dark','style'],[1440,'light','comic']]){
  const c=await b.newContext({viewport:{width,height:900},colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block'});await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),error=[],bad=[]; p.on('pageerror',e=>error.push(e.message));p.on('response',x=>{if(x.url().startsWith(origin)&&x.status()>=400)bad.push(x.url());});
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="seller"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.locator('#btnTheme').click(); await p.locator('#themePanel .th-pre [data-pre="'+theme+'"]').click();await p.locator('#themeLayout').check();await p.locator('#thX').click();
  assert.equal(await p.locator('html').getAttribute('data-pre'),theme);
  if(width<1024)await p.locator('#mnav [data-mt=rating]').click();
  const card=p.locator('#ratingCard'), portrait=card.locator('.rr-winner .rating-avatar'), actualWinner=card.locator('.rr-winner h3');
  await portrait.waitFor();
  assert.equal(await card.locator(".rr-filters .dd").count(),0);
  assert.equal(Math.round((await portrait.boundingBox()).width),88);
  assert.equal(await card.locator('.rr-winner .rr-first').innerText(),'1 место');
  assert.equal(await actualWinner.textContent(),await p.evaluate(()=>DATA.rating[0].name));
  assert.equal(await card.locator('.rr-winner .rr-award').innerText(),'👑 Звезда команды');
  assert.equal(await portrait.locator('img').count(),0);
  assert.equal(await portrait.locator('span').textContent(),await p.evaluate(()=>DATA.rating[0].name.split(/\s+/).slice(0,2).map(s=>s[0]).join('').toLocaleUpperCase('ru-RU')));
  assert.equal(await card.locator('.rr-leaders li').count(),5);
  assert.equal(await card.locator('.rr-rest li').count(),7);
  const winShot=process.env.SCREENSHOT_DIR;
  if(winShot)await p.screenshot({path:path.join(winShot,scheme+'-'+width+'.png')});
  const bg=async selector=>card.locator(selector).evaluate(el=>getComputedStyle(el).backgroundColor);
  assert.notEqual(await bg('li[data-rank="1"]'),await bg('li[data-rank="2"]'));
  assert.notEqual(await bg('li[data-rank="5"]'),await bg('li[data-rank="6"]'));
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1));
  assert.equal(await card.locator('#rrType').isVisible(),true);
  assert.equal(await card.locator('[data-rt=all]').isVisible(),false);
  const choose=k=>card.locator('#rrType').selectOption(k);
  const desktop=width>=1024,basis=card.locator('#rrBasis'), guide=card.locator('.rr-guide');
  const explanations={all:'По общему обороту в рублях.',smart:'По обороту телефонов в рублях.',acc:'По обороту аксессуаров в рублях.',screen:'По количеству проданных плёнок и стёкол.',serv:'По обороту услуг в рублях.',ins:'По обороту страховок в рублях.',sim:'По количеству подключений SIM-карт.'};
  if(desktop){
   assert.equal(await basis.innerText(),explanations.all);
   assert.equal(await card.locator('#rrType').getAttribute('aria-describedby'),'rrBasis');
   const summary=guide.locator('summary');
   assert.equal(await summary.innerText(),'Как считается рейтинг');
   assert.ok((await summary.boundingBox()).y<(await portrait.boundingBox()).y);
   await summary.focus();await p.keyboard.press('Enter');
   assert.equal(await guide.evaluate(el=>el.open),true);
   assert.ok(await guide.getByText('Общий рейтинг — по сумме оборота в рублях:',{exact:false}).isVisible());
   assert.equal(await guide.locator('dl dd').count(),7);
   await p.keyboard.press('Enter');
   assert.equal(await guide.evaluate(el=>el.open),false);
  }else{
   assert.equal(await basis.count(),0);
   assert.equal(await guide.locator('summary').innerText(),'Как устроен рейтинг');
  }
  for(const key of ['smart','acc','screen','serv','ins','sim']){
   await choose(key);
   if(desktop)assert.equal(await basis.innerText(),explanations[key]);
   const names=await p.evaluate(k=>DATA.ratings[k].map(r=>r.name),key);
   assert.equal(await actualWinner.textContent(),names[0]);
   assert.deepEqual(await card.locator('.rlist .rating-display').allTextContents(),names);
   assert.equal(await card.locator('[data-rt="'+key+'"]').getAttribute('aria-pressed'),'true');
   assert.equal(await card.locator('#rrType').inputValue(),key);
   assert.match(await card.locator('#rrStatus').textContent(),/Победитель:/);
  }
  await card.locator('[data-rating-own]').focus();await p.keyboard.press('Enter');assert.equal(await p.evaluate(()=>document.activeElement.id),'ratingOwnRow');
  if(width===390){
   await p.evaluate(()=>{DATA.ratings.screen=[];});
   await choose('screen');
   assert.equal(await portrait.count(),0);assert.equal(await card.locator('[data-rating-own]').count(),0);
   assert.match(await card.locator('.empty').textContent(),/рейтинга пока нет/);
   await p.evaluate(()=>{const me=DATA.ratings.acc.find(r=>r.me);DATA.ratings.acc=[{...me,place:1}];});
   await choose('acc');
   assert.equal(await portrait.getAttribute('data-avatar-key'),await card.locator('.rlist li.me .rating-avatar').getAttribute('data-avatar-key'));
   await p.locator('#btnTheme').click();await p.locator('#avatarOpen').click();
   const dlg=p.locator('#profileAvatarDialog');await dlg.locator('[data-av-choose]:enabled').waitFor();
   const buffer=Buffer.from(await p.evaluate(()=>{const cv=document.createElement('canvas');cv.width=cv.height=160;cv.getContext('2d').fillRect(0,0,160,160);return cv.toDataURL('image/png').split(',')[1];}),'base64');
   await dlg.locator('[data-av-file]').setInputFiles({name:'portrait.png',mimeType:'image/png',buffer});
   await dlg.locator('[data-av-save]:enabled').click();await dlg.waitFor({state:'detached'});await p.locator('#profileAvatarToast').getByText('Аватарка сохранена.').waitFor();
   await portrait.locator('img').waitFor();
   assert.equal(await portrait.locator('img').getAttribute('src'),await card.locator('.rlist li.me img').getAttribute('src'));
   await p.locator('#btnTheme').click();await p.locator('#avatarOpen').click();
   await dlg.locator('[data-av-delete]').click();
   await portrait.locator('img').waitFor({state:'detached'});
   await p.keyboard.press('Escape');
  }
  if(!await p.locator('#themePanel').isVisible())await p.locator('#btnTheme').click();
  await p.locator('#themeLayout').uncheck();await p.locator('#thX').click();
  assert.equal(await p.locator('html').getAttribute('data-design'),null);
  if(width>=1024){
   assert.ok(await card.locator('.rr-winner').isVisible());
   assert.equal(await basis.innerText(),explanations.sim);
   assert.equal(await card.locator('.rr-leaders li').count(),5);
  }else{
   assert.ok(await card.locator('.rr-winner').isVisible());
   assert.equal(Math.round((await portrait.boundingBox()).width),88);
   assert.ok(await card.locator('.rtop li .rating-avatar').count()>0);
  }
  assert.deepEqual(error,[]);assert.deepEqual(bad,[]);
  console.log('PASS',width,scheme,theme,'portrait, initials, rankings, own row and per-device layout');
  await c.close();
 }
 }finally{await b.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
