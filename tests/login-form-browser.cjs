const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'};
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
   const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
   assert.ok(f.startsWith(root+'/'));res.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));
 }catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{}),args:['--no-sandbox']});
 try{
 for(const [width,scheme,season] of [[1440,'dark',true],[390,'light',true],[320,'dark',false]]){
   const ctx=await browser.newContext({viewport:{width,height:width>600?900:720},hasTouch:width<600,colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block'});
   await ctx.addInitScript(season=>{localStorage.setItem('ny',season?'1':'0');localStorage.setItem('demoMode','1');},season);
   let outcome={status:'enter'}, release, deferred, requests=[], session='session-fixture';
   await ctx.route('**/*',async r=>{
     if(r.request().url().startsWith(origin+'/'))return r.continue();
     if(!r.request().url().startsWith('https://script.google.com/macros/')||r.request().method()!=='POST')return r.abort();
     const q=r.request().postDataJSON();requests.push(q);
     if(deferred&&q.action==='login')await new Promise(r=>{release=r});
     if(outcome==='offline')return r.abort('failed');
     const data= q.action==='data'?{error:'auth'}:q.action==='news_list'?{items:[]}:outcome;
     await r.fulfill({json:data,headers:{'access-control-allow-origin':'*'}});
   });
   const p=await ctx.newPage(), errors=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>errors.push(e.message));
   await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
   const g=id=>p.locator('#'+id), err=g('loginErr'), wait=regex=>err.getByText(regex).waitFor();
   const login=g('inLogin'),pin=g('inPin'),submit=g('btnLogin');
   assert.equal(await g('demoHint').count(),0);
   if(season){
     await p.waitForFunction(()=>document.documentElement.hasAttribute('data-ny'));
     assert.equal(await p.locator('#nyCv').count(),0,'login snowfall does not use a canvas');
     assert.ok(await p.locator('#login .lg-snow').isVisible());
   }
   assert.equal(await p.evaluate(()=>DEMO),false);
   assert.equal(await p.evaluate(()=>!!store.get('demoMode')),false);
   assert.ok(await p.getByRole('textbox',{name:'Фамилия и имя'}).isVisible());
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   assert.ok(await pin.isVisible());
   assert.equal(await pin.getAttribute('inputmode'),'numeric');
   assert.equal(await pin.getAttribute('type'),'password');
   assert.equal(await p.locator('label[for=inPin]').textContent(),'PIN-код');
   assert.equal(await p.locator('label[for=inLogin]').textContent(),'Фамилия и имя');
   for(const f of [pin,login])assert.ok(await f.evaluate(el=>el.offsetHeight>=48 && parseInt(getComputedStyle(el).fontSize)>=16));
   await login.focus();await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement.id),'inPin');
   const untouched=requests.length;await pin.fill('a123');assert.equal(await pin.inputValue(),'123');assert.equal(requests.length,untouched);
   assert.equal(await g('inPin2').isVisible(),false);
   assert.equal(await p.locator('#btnPinHelp, #btnInstall, #installHint').count(),0);
   if(process.env.LOGIN_PREVIEW&&[390,1440].includes(width))await g('loginForm').screenshot({path:process.env.LOGIN_PREVIEW+'-'+width+'.png'});
   outcome={error:'no_access'};await login.fill('ТМ Тестовый');await pin.fill('1234');await submit.click();await wait(/без приставки «ТМ»/);
   assert.equal(requests[0].action,'login','regular login sends no start request');
   outcome={error:'ambiguous'};await login.fill('Тестовый');await pin.fill('1234');await submit.click();await wait(/фамилию и имя полностью/);
   outcome='offline';await pin.fill('1234');await submit.click();await wait(/Сервер не ответил/);assert.equal(await submit.isEnabled(),true);
   outcome={error:'bad_credentials'};deferred=true;await pin.fill('1234');await submit.click();
   await p.waitForFunction(()=>document.querySelector('#loginForm').getAttribute('aria-busy')==='true');
   assert.equal(await g('btnIntranet').isEnabled(),false);assert.equal(await login.getAttribute('readonly'),'');
   const seen=requests.length;
   await p.evaluate(()=>document.querySelector('#loginForm').requestSubmit());
   await p.waitForTimeout(100);assert.equal(requests.length,seen);deferred=false;release();
   await wait(/Неверный PIN/);
   assert.equal(await pin.getAttribute('aria-invalid'),'true');
   assert.equal(await pin.getAttribute('aria-describedby'),'loginErr');
   await p.waitForFunction(()=>document.activeElement.id==='inPin');
   assert.equal(requests.at(-1).action,'login');
   assert.equal(await g('inPin2').isVisible(),false);
   const count=requests.length;await pin.fill('123');await submit.click();await wait(/ровно из 4 цифр/);assert.equal(requests.length,count);
   outcome={error:'bad_credentials'};await pin.fill('1234');await submit.click();await wait(/Неверный PIN/);assert.ok(await pin.isVisible());
   outcome={error:'need_pin'};await submit.click();await wait(/PIN ещё не задан/);await g('inPin2').waitFor();
   assert.equal(await p.locator('label[for=inPin]').textContent(),'Новый PIN');
   assert.ok(await p.getByText('Повторите PIN',{exact:true}).isVisible());
   assert.ok(await g('loginLead').isVisible());
   assert.match(await g('loginLead').textContent(),/Придумайте новый PIN/);
   assert.equal(await pin.getAttribute('aria-invalid'),null);
   assert.equal(requests.at(-1).action,'login','direct access never implicitly submits registration');
   const after=requests.length;await pin.fill('1234');await g('inPin2').fill('4321');await submit.click();await wait(/не совпадают/);assert.equal(requests.length,after);
   outcome={error:'already_set'};await g('inPin2').fill('1234');await submit.click();await wait(/PIN уже задан/);assert.equal(await g('inPin2').isVisible(),false);
   assert.equal(requests.at(-1).action,'setpin');
   outcome={error:'need_pin'};await pin.fill('1234');await submit.click();await g('inPin2').waitFor();
   assert.equal(await login.isVisible(),false);await g('btnBack').click();await login.waitFor();assert.equal(await pin.inputValue(),'');
   outcome={error:'locked'};await pin.fill('1234');await submit.click();await wait(/10 минут/);await login.waitFor();
   await g('btnIntranet').click();await g('stepDemo').waitFor();await g('btnDemoBack').click();await login.waitFor();
   outcome={token:session};await pin.fill('1234');await submit.click();await login.waitFor();await wait(/Сессия истекла/);
   assert.deepEqual(requests.map(r=>r.action).filter(a=>a==='start').length,0,'no separate PIN help queries');
   assert.equal(requests.findLast(r=>r.action==='login').pin,'1234');
   assert.equal(await p.evaluate(()=>!!store.get('token')),false);
   assert.deepEqual(errors,[]);
   console.log('PASS',width,scheme,'legacy demo state, login labels/layout, no access, ambiguity, offline, busy/duplicate, short PIN, invalid PIN, first PIN, reset, lockout, expired session, demo back');
   await ctx.close();
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
