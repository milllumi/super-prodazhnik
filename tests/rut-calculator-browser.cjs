const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const date='08.12.2026',scope='test-scope',salons=[{code:'001',name:'Учебный салон А',brand:'т2',date}];
const adminSchema=[{id:'common:card',label:'Доля продаж по карте',allowed:[0,1000]},{id:'common:training',label:'Тренинг',allowed:[0,3000]}];
const fixture={valid:true,scenarioComplete:false,scenarioTotal:null,payrollConfirmed:false,date,scope,salons,adminSchema,workedCategory:{salon:salons[0].name,category:'Стандарт',hours:38},base:{cap:9000},
 blocks:[{label:'Оклад',amount:null,source:'manual_scenario'},{label:'Личные продажи',amount:null,source:'manual_scenario'},{label:'Административный блок',amount:null,source:'manual'},{label:'Экономический блок',amount:0,source:'snapshot'}],
 economic:{rows:[{label:'Телефоны за вычетом выкупов',earned:0,pct:0,factor:1}]},operator:{unknown:1,rows:[{label:'MNP',salon:'Учебный салон А',pct:null,closed:null}]},blacklist:{low:.575,high:1.1,rows:[]},totals:{intensive:null},issues:['Первичный факт не подтверждён']};
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
  const pathname=new URL(req.url,'http://127.0.0.1').pathname,p=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));if(!p.startsWith(root+'/'))throw Error();
  res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(p)]||'application/octet-stream');res.end(await fs.readFile(p));
 }catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{}),args:['--no-sandbox']});
 try{
 for(const [width,scheme,preset] of [[1440,'light','classic'],[390,'dark','pixel'],[1440,'dark','style'],[320,'light','comic']]){
  const context=await browser.newContext({viewport:{width,height:900},hasTouch:width<600,colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block'});
  await context.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await context.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await context.newPage();p.setDefaultTimeout(10000);
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="manager"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.locator('#siteBoot .sl-screen').waitFor({state:'hidden'});
  await p.evaluate(({fixture,preset,scheme})=>{
   store.set(themeKey(),JSON.stringify({pre:preset,scheme,layout:true}));themeLoad();
   window.RUT_CALCULATOR_CONFIG={enabled:true,apiUrl:API_URL};window.__rutCalls=[];window.__rutChanged=false;
   const original=api;api=(req,opts)=>{
    if(req.action==='rut_calculator_get'){window.__rutCalls.push(req.action);return Promise.resolve(window.__rutError?{error:window.__rutError}:fixture);}
    if(req.action==='rut_calculator_scenario'){window.__rutCalls.push({scope:req.scope,scenario:req.scenario});if(window.__rutError)return Promise.resolve({error:window.__rutError});if(window.__rutPending)return new Promise(resolve=>{window.__rutFinish=()=>resolve({...fixture,scenarioComplete:true,scenarioTotal:79000});});return Promise.resolve(window.__rutChanged?{error:'scope_changed'}:{...fixture,scenarioComplete:true,scenarioTotal:79000,totals:{chs:1,intensive:1,bonusAfterModifiers:45000}});}
    return original(req,opts);
   };
   setTab('bonus');
  },{fixture,preset,scheme});
  const host=p.locator('#rut-calculator');await host.getByRole('heading',{name:'Калькулятор бонуса'}).waitFor();
  assert.equal(await p.locator('#calc').isVisible(),false);assert.equal(await host.locator('.hero-big').innerText(),'—');
  assert.match(await host.locator('.rut-breakdown').innerText(),/Первичный факт не подтверждён/);
  const field=k=>host.locator('[data-rut-field="'+k+'"]');
  await field('grade').selectOption('3');assert.equal(await field('category').count(),0);assert.ok(await p.getByText(/38 ч по месячной выгрузке/).isVisible());
  await field('hours').fill('160');await field('normHours').fill('160');await field('salesGross').fill('0');await field('intensiveApplicable').selectOption('false');
  assert.equal(await field('intensivePct').isDisabled(),true);
  assert.equal(await host.locator('[data-rut-training="1"]').isVisible(),false);
  await host.locator('[data-rut-admin="common:card"]').selectOption('0');
  assert.equal(await host.locator('.rut-summary').isVisible(),false);
  await host.getByRole('button',{name:'Рассчитать сценарий'}).click();
  await host.locator('.hero-big').filter({hasText:/79\s*000/}).waitFor();
  const calls=await p.evaluate(()=>window.__rutCalls);assert.equal(calls[1].scope,scope);assert.equal(calls[1].scenario.salesGross,0);assert.equal(calls[1].scenario.admin['common:card'],0);assert.equal(Object.hasOwn(calls[1].scenario.admin,'common:training'),false);
  const layout=await host.evaluate(h=>({client:h.clientWidth,scroll:h.scrollWidth,numeric:[...h.querySelectorAll('.rut-line strong,.hero-big')].every(e=>getComputedStyle(e).whiteSpace==='nowrap'),inputs:[...h.querySelectorAll('input,select')].filter(e=>e.getClientRects().length).every(e=>e.getBoundingClientRect().width>0)}));
  assert.ok(layout.scroll<=layout.client+2,'calculator must not overflow');assert.ok(layout.numeric,'numeric fields must not wrap');assert.ok(layout.inputs);
  await p.evaluate(()=>window.__rutChanged=true);await host.getByRole('button',{name:'Рассчитать сценарий'}).click();await host.getByText('Закрепления изменились. Обновите данные.').waitFor();assert.equal(await host.locator('.hero-big').count(),0);
  await host.getByRole('button',{name:'Повторить'}).click();await host.getByRole('heading',{name:'Калькулятор бонуса'}).waitFor();assert.equal(await field('hours').inputValue(),'');
  await p.evaluate(()=>{window.RUT_CALCULATOR_CONFIG.enabled=false;ensureCalc();});assert.equal(await host.isVisible(),false);assert.equal(await host.locator('form').count(),0);
  // A stalled request must expire even when the API ignores the abort signal.
  await p.evaluate(()=>{window.RUT_CALCULATOR_CONFIG.enabled=true;window.__rutChanged=false;ensureCalc();});
  await host.getByRole('heading',{name:'Калькулятор бонуса'}).waitFor();
  await p.evaluate(()=>{window.__rutPending=true;window.__rutFinish=null;const original=window.setTimeout;window.__rutRestoreTimer=()=>{window.setTimeout=original;};window.setTimeout=(fn,ms,...args)=>original(fn,ms===60000?100:ms,...args);});
  await host.getByRole('button',{name:'Рассчитать сценарий'}).click();
  assert.equal(await host.locator('.rut-summary').isVisible(),false);
  await host.getByText('Сервер не ответил вовремя. Повторите запрос.').waitFor();
  await p.evaluate(async()=>{window.__rutRestoreTimer();window.__rutFinish();await Promise.resolve();window.__rutPending=false;window.__rutFinish=null;});
  assert.equal(await host.locator('.hero-big').count(),0);
  await host.getByRole('button',{name:'Повторить'}).click();
  await host.getByRole('heading',{name:'Калькулятор бонуса'}).waitFor();
  await p.evaluate(()=>{window.RUT_CALCULATOR_CONFIG.enabled=false;ensureCalc();});
  // Leaving the section discards manual values and invalidates outstanding responses.
  await p.evaluate(()=>{window.RUT_CALCULATOR_CONFIG.enabled=true;window.__rutChanged=false;window.__rutPending=true;ensureCalc();});
  await host.getByRole('heading',{name:'Калькулятор бонуса'}).waitFor();
  await field('hours').fill('160');
  await host.getByRole('button',{name:'Рассчитать сценарий'}).click();
  await p.waitForFunction(()=>typeof window.__rutFinish==='function');
  await p.evaluate(async()=>{setTab('results');window.__rutFinish();await Promise.resolve();await Promise.resolve();});
  assert.equal(await host.isVisible(),false);
  assert.equal(await host.locator('*').count(),0);
  const reads=await p.evaluate(()=>window.__rutCalls.filter(x=>x==='rut_calculator_get').length);
  await p.evaluate(()=>{window.__rutPending=false;window.__rutFinish=null;setTab('bonus');});
  await host.getByRole('heading',{name:'Калькулятор бонуса'}).waitFor();
  assert.equal(await field('hours').inputValue(),'');
  assert.equal(await p.evaluate(()=>window.__rutCalls.filter(x=>x==='rut_calculator_get').length),reads+1);
  // A role downgrade must clear the module even if the manager section remains selected.
  await p.evaluate(()=>{window.__rutRole=DATA.roleTitle;DATA.roleTitle='ТМ';switchRole('manager',DATA);});
  assert.equal(await host.locator('*').count(),0);
  await p.evaluate(()=>{DATA.roleTitle=window.__rutRole;switchRole('manager',DATA);setTab('bonus');});
  await host.getByRole('heading',{name:'Калькулятор бонуса'}).waitFor();
  // Explicit API denials must remove all previous amounts and manual input.
  for(const [code,message] of [['auth','Доступ не подтверждён. Войдите заново.'],['forbidden','Доступ не подтверждён. Войдите заново.'],['feature_disabled','Калькулятор пока не включён в этом окружении.']]){
   await field('hours').fill('160');
   await p.evaluate(code=>{window.__rutError=code;},code);
   await host.getByRole('button',{name:'Рассчитать сценарий'}).click();
   await host.getByText(message,{exact:true}).waitFor();
   assert.equal(await host.locator('.hero-big').count(),0);
   assert.equal(await host.locator('form').count(),0);
   await host.getByRole('button',{name:'Повторить'}).click();
   await host.getByText(message,{exact:true}).waitFor();
   assert.equal(await host.locator('form').count(),0);
   await p.evaluate(()=>{window.__rutError=null;});
   await host.getByRole('button',{name:'Повторить'}).click();
   await host.getByRole('heading',{name:'Калькулятор бонуса'}).waitFor();
   assert.equal(await field('hours').inputValue(),'');
   assert.equal(await host.locator('.hero-big').innerText(),'—');
  }
  // Late scenario response must not restore a signed-out user's data.
  await p.evaluate(()=>{window.RUT_CALCULATOR_CONFIG.enabled=true;window.__rutChanged=false;window.__rutPending=true;window.__rutFinish=null;ensureCalc();});
  await host.getByRole('heading',{name:'Калькулятор бонуса'}).waitFor();
  await host.getByRole('button',{name:'Рассчитать сценарий'}).click();
  await p.waitForFunction(()=>typeof window.__rutFinish==='function');
  await p.evaluate(async()=>{document.querySelector('#btnLogout').click();window.__rutFinish();await Promise.resolve();await Promise.resolve();});
  assert.equal(await host.isVisible(),false);
  assert.equal(await host.locator('*').count(),0);
  await context.close();console.log('PASS RUT calculator '+preset+' '+scheme+' '+width);
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1);});
