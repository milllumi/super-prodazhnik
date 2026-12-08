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
 for(const [width,role,pref] of [[1440,'ТМ','light'],[390,'ТМ','light'],[390,'РТТ','dark'],[320,'УТТ','light'],[390,'СП','dark']]){
  const context=await browser.newContext({viewport:{width,height:900},colorScheme:pref,reducedMotion:'reduce',serviceWorkers:'block'});
  await context.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await context.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await context.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>{error.push(e.message); console.error(e.stack)});
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="'+(role==='ТМ'?'tm':role==='СП'?'seller':'manager')+'"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.evaluate(role=>{
   DATA.roleTitle=role;
   const pending={id:'a01',c:'2001',s:'Салон А',d:'02.12.2026',iso:'2026-12-02',h:13,mi:10,ph:{n:'Смартфон AA',k:590,q:1},it:[],sKey:'a',e:'Кассовый Тестов',employeeKey:'e1',employeeName:'Кассовый Тестов',type:'smart',status:'pending',promo:'unknown'};
   const old={...pending,id:'a02',c:'2002',d:'09.12.2026',iso:'2026-12-09',status:'review',reason:'terms',comment:{ok:false,text:'Условия',reason:'terms',by:'Тестов',at:'09.12.2026'}};
   const a={id:'a',n:'Салон А',managers:role==='ТМ'?[{id:'m1',n:'Первый Тестов',role:'РТТ'}]:[]}, b={id:'b',n:'Салон Б',managers:[]};
   const example={version:1,role,first:'2026-10-01',latest:'2026-12-09',promoSource:false,salons:role==='ТМ'?[a,b]:[a],checks:[pending,old],counts:[{s:'a',d:pending.iso,t:'smart',n:10},{s:'a',d:old.iso,t:'smart',n:5}]};
   const oldApi=api;window.apiRequests=[]; window.commentFetches=0;
   api=async(params,opts)=>{
    if(params.action==='receipt_dashboard')return example;
    if(params.action==='attach_tasks'){commentFetches++;return {taskScope:role==='СП'?'me':'tt',taskBound:true,canConfirm:role==='ТМ',taskChecks:[pending,old],taskComments:commentFetches===1?{a02:old.comment}:{a01:{ok:true,text:'Старый комментарий',by:'Тестов',at:'09.12.2026',decision:'closed'},a02:old.comment}};}
    if(params.action==='att_comment'){apiRequests.push(params);return {ok:true,comment:{ok:false,text:params.text,reason:params.reason,by:'Тестов',at:'09.12.2026'}};}
    if(params.action==='att_confirm'){apiRequests.push(params);return {ok:true,comment:{ok:true,text:'Условия',by:'Тестов',at:'09.12.2026',decision:params.decision,reason:'terms',evidence:params.evidence}};}
    return oldApi(params,opts);
   };
   window.lastRequest=null;
   const guarded=api;api=(params,opts)=>{if(params.action==='receipt_dashboard')window.lastRequest=params.action;return guarded(params,opts);};
   setTab('attach');
  },role);
  const tab=p.locator('#m-attach [data-attach-subpage=analytics]');
  if(role==='СП'){
    assert.equal(await tab.count(),0);await p.evaluate(()=>setTab('attach-analytics'));
    assert.equal(await p.evaluate(()=>lastRequest),null);await context.close();continue;
  }
  await tab.click();
  assert.equal(await tab.getAttribute('aria-current'),'page');
  assert.match(p.url(),/#receipt-analytics$/);
  assert.equal(await p.locator('#tasksModal').count(),0);
  const host=p.locator('#rdash-host');
  await host.locator('.kpi').first().waitFor().catch(async e=>{console.error(await p.locator('#tkBody').innerText());throw e});
  assert.match(await host.locator('.kpi').first().innerText(),/13,3%/);
  assert.equal(await host.locator('.salon').count(),role==='ТМ'?2:1);
  assert.equal(await host.locator('#group').isVisible(),role==='ТМ');
  const head=host.locator('.rdash-heading');
  for(const [pre,scheme] of [['classic','light'],['pixel','dark'],['style','light'],['comic','dark'],['classic','dark'],['pixel','light'],['style','dark'],['comic','light']]){
   await p.evaluate(([pre,scheme])=>{store.set(themeKey(),JSON.stringify({pre,scheme,layout:true}));themeLoad();document.documentElement.setAttribute('data-ny','');},[pre,scheme]);
   await head.waitFor();
   const appearance=await head.evaluate(el=>{
    const css=getComputedStyle(el),t=el.querySelector('h1'),k=el.querySelector('.rdash-kicker'),ctx=el.querySelector('.rdash-context'),scope=ctx.querySelector('#scope');
    const ink=document.createElement('span');ink.style.color='var(--text)';el.append(ink);
    const themeText=getComputedStyle(ink).color;ink.remove();
    return {image:css.backgroundImage,fill:css.backgroundColor,decor:getComputedStyle(el,'::after').content,title:getComputedStyle(t).color,themeText,fit:[t,k,ctx,scope].every(x=>x.scrollWidth<=x.clientWidth+1),hasScope:scope.textContent.includes('закреплённых')};
   });
   assert.deepEqual(appearance,{image:'none',fill:'rgba(0, 0, 0, 0)',decor:'none',title:appearance.themeText,themeText:appearance.themeText,fit:true,hasScope:true},pre+'/'+scheme);
   if(process.env.HERO_PREVIEW&&pre==='style'&&scheme==='light')await p.locator('#m-attach').screenshot({path:process.env.HERO_PREVIEW+'-'+width+'.png',animations:'disabled'});
  }
  await p.evaluate(scheme=>{store.set(themeKey(),JSON.stringify({pre:'classic',scheme,layout:true}));themeLoad();document.documentElement.removeAttribute('data-ny');},pref);

  if(process.env.RECEIPT_PREVIEW&&role==='ТМ')await p.screenshot({path:process.env.RECEIPT_PREVIEW,animations:'disabled'});
  assert.deepEqual(await host.evaluate(x=>{const edge=x.getBoundingClientRect().right;return x.scrollWidth<=x.clientWidth+1?[]:[x.scrollWidth,x.clientWidth,...[...x.querySelectorAll('*')].filter(e=>e.getBoundingClientRect().right>edge+1).slice(0,20).map(e=>[e.tagName,e.id,e.className,e.getBoundingClientRect().right,e.textContent.slice(0,100),getComputedStyle(e).width,getComputedStyle(e).whiteSpace,e.parentElement.className])]},),[]);
  await host.locator('#trend button').first().click();assert.match(await host.locator('#context').innerText(),/Смартфоны/);
  await host.locator('#receipts button').first().click();
  const modal=p.locator('#atq');await modal.waitFor();assert.match(await modal.innerText(),/Смартфон AA/);
  await modal.locator('#atqT').fill('Клиенту предложили услугу');
  await modal.locator('#atqSend').click();assert.match(await modal.locator('#atqMsg').innerText(),/Выберите причину/);
  const picker=modal.locator('.receipt-reason-picker');
  const trigger=picker.locator('summary');
  const reasons=['Не знал про акцию','Забыл про акцию','Клиент отказался'];
  for(const [pre,scheme] of [['classic','light'],['pixel','dark'],['comic','dark'],['style','light']]){
    await p.evaluate(([pre,scheme])=>{store.set(themeKey(),JSON.stringify({pre,scheme,layout:true}));themeLoad();},[pre,scheme]);
    await trigger.press('ArrowDown');
    assert.deepEqual(await picker.getByRole('button').allTextContents(),reasons);
    const colors=await picker.locator('.receipt-reason-menu').evaluate(el=>{
      const t=document.createElement('span');t.style.background='var(--ct-menu-surface)';el.append(t);
      const actual=getComputedStyle(el).backgroundColor,expected=getComputedStyle(t).backgroundColor;t.remove();
      return [actual,expected,el.scrollWidth<=el.clientWidth+1];
    });
    assert.equal(colors[0],colors[1]);assert.equal(colors[2],true);assert.notEqual(colors[0],'rgba(0, 0, 0, 0)');
    await p.keyboard.press('Escape');
    assert.equal(await modal.isVisible(),true);assert.equal(await picker.locator('.receipt-reason-menu').isVisible(),false);
  }
  await modal.locator('#atqX').click();
  await host.locator('#trend button').first().click();
  await host.locator('#receipts button').first().click();
  await modal.locator('#atqT').fill('Клиенту предложили услугу');
  await trigger.click();
  const code=role==='ТМ'?'promoUnaware':role==='РТТ'?'promoForgot':'refuse';
  const picked=picker.locator('[data-reason-code="'+code+'"]');
  await picked.click();assert.equal(await modal.locator('#atqReason').inputValue(),code);
  await modal.locator('#atqSend').click();
  assert.equal(await p.evaluate(()=>apiRequests[0].reason),code);
  await modal.getByText('Клиенту предложили услугу').waitFor();
  if(role==='ТМ'){
   await modal.locator('[data-att-verdict=violation]').click();assert.match(await modal.locator('#atqVerdictMsg').innerText(),/чем это подтверждается/);assert.equal(await modal.locator('#atqEvidence').getAttribute('aria-invalid'),'true');
   await modal.locator('#atqEvidence').fill('Учебный пример доказательства');await modal.locator('[data-att-verdict=violation]').click();
   await modal.getByText('Нарушение подтверждено',{exact:true}).waitFor();
  }else assert.equal(await modal.locator('[data-att-verdict]').count(),0);
  await modal.locator('#atqX').click();
  await host.locator('#clearDrill').click();
  assert.match(await host.locator('#reasons').innerText(),/Не знал про акцию/);
  assert.match(await host.locator('#reasons').innerText(),/Забыл про акцию/);
  assert.match(await host.locator('#reasons').innerText(),/Клиент отказался/);
  assert.match(await host.locator('#reasons').innerText(),/Прежние причины/);
  await host.locator('.rfilters > summary').click();
  const analyticsPicker=host.locator('.rfilters .receipt-reason-picker');
  await analyticsPicker.locator('summary').click();
  await analyticsPicker.locator('[data-reason-code=legacy]').click();
  assert.match(await host.locator('#receipts').innerText(),/Условия акции/);
  await host.locator('#clearDrill').click();

  assert.match(await host.locator('#promos').innerText(),/Нет данных об акции/);
  const ct=p.locator('#m-attach [data-attach-subpage=comments]');
  await ct.click();
  const commentPage=p.locator('#rdash-comments');
  await commentPage.waitFor();
  assert.match(p.url(),/#receipt-comments$/);
  assert.match(await commentPage.innerText(),/Условия/);
  assert.match(await commentPage.locator('[data-rc=review]').innerText(),/1/);
  await commentPage.locator('[data-rc-open=a02]').click();
  assert.match(await modal.innerText(),/Условия/);
  assert.match(await modal.locator('.rd-saved-reason').innerText(),/Условия акции/);
  assert.equal(await modal.locator('.rd-receipt-header h2').count(),1);
  assert.equal(await modal.locator('.rd-receipt-facts dd').count(),3);
  assert.equal(await modal.locator('.rd-receipt-body').evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);
  if(role==='ТМ'){
   const geometry=await modal.locator('.rd-receipt-verdicts').evaluate(e=>{const [a,b]=e.querySelectorAll('button'),x=a.getBoundingClientRect(),y=b.getBoundingClientRect();return [Math.min(x.height,y.height),Math.max(y.x-x.right,y.y-x.bottom),getComputedStyle(a).backgroundColor===getComputedStyle(b).backgroundColor];});
   assert.ok(geometry[0]>=44); assert.ok(geometry[1]>=7); assert.equal(geometry[2],false);
   if(process.env.MODAL_PREVIEW)await modal.locator('.rd-receipt-dialog').screenshot({path:process.env.MODAL_PREVIEW+'-'+width+'.png',animations:'disabled'});
  }

  assert.equal(await modal.locator('[data-att-verdict]').count(),role==='ТМ'?2:0);
  await modal.locator('#atqX').click();
  await commentPage.locator('[data-rc-refresh]').click();
  assert.match(await commentPage.innerText(),/Старый комментарий/);
  await commentPage.locator('[data-rc-open=a01]').click();
  assert.match(await modal.locator('.rd-saved-reason').innerText(),/Не сохранена в записи/);
  await modal.locator('#atqX').click();

  assert.match(await commentPage.locator('[data-rc=confirmed]').innerText(),/1/);
  await commentPage.locator('[data-rc=confirmed]').click();
  assert.match(await commentPage.innerText(),/Старый комментарий/);
  assert.doesNotMatch(await commentPage.innerText(),/Условия/);
  await tab.click();await host.locator('.kpi').first().waitFor();
  await p.evaluate(()=>tasksOpen());
  assert.equal(await p.locator('#tasksModal [data-tk=attdash]').count(),0);
  await p.locator('#tkX').click();
  await p.locator('#m-attach [data-attach-subpage=overview]').click();
  await host.waitFor({state:'detached'});
  assert.match(p.url(),/#attachment$/);
  await p.goBack();
  await host.locator('.kpi').first().waitFor();
  assert.equal(await tab.getAttribute('aria-current'),'page');
  assert.deepEqual(error,[]);
  console.log('PASS',width,role,'scope, draw, pin, comment, guard, decisions');
  await context.close();
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
