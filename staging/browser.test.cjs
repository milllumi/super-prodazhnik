'use strict';
// Actual Chromium and loopback HTTP. Synthetic accounts only; no interception of API responses.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),{chromium}=require('playwright'),{create}=require('./server.cjs'),Access=require('./access.cjs');
async function run(){
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'sp-browser-')),password='browser-fixture-private-gate-0123456789',out=path.join(process.cwd(),'audit-staging-browser-screenshots');let app,browser,n=0;
 const eq=(a,b)=>{assert.deepEqual(a,b);n++};
 try{
  Access.provision(directory);app=create({password,accessDirectory:directory});const origin=await app.listen();browser=await chromium.launch({headless:true});await fs.mkdir(out,{recursive:true});
  for(const [name,viewport] of [['desktop',{width:1440,height:900}],['touch',{width:390,height:844}],['narrow',{width:320,height:640}]]){
   const context=await browser.newContext({viewport,isMobile:name!=='desktop',hasTouch:name!=='desktop',httpCredentials:{username:'staging',password}}),page=await context.newPage(),errors=[],external=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('request',req=>{if(!req.url().startsWith(origin+'/'))external.push(req.url())});
   const $=id=>page.locator('#'+id),waitEnabled=async id=>{await page.waitForFunction(id=>!document.getElementById(id).disabled,id);eq(await $(id).isEnabled(),true)};
   const status=async text=>{await page.waitForFunction(t=>document.getElementById('status').textContent.includes(t),text);n++};
   const login=async (account,role)=>{await $('account').selectOption(account);await $('pin').fill('0000');await $('login').click();await status('Тестовая роль: '+role)};
   const empty=async id=>{eq(await $(id).locator('table').count(),0)};
   try{
    await page.goto(origin+'/');eq(await page.title(),'SUPER PROдажник — закрытый тестовый контур');
    for(const [account,role] of [['demo-sp','СП'],['demo-ptt','ПТТ'],['demo-new','НОВИЧОК']]){await login(account,role);for(const id of ['reportLoad','monthLoad','selectedLoad','accessRead'])eq(await $(id).isDisabled(),true)}
    for(const [account,role,codes] of [['demo-rtt','РТТ',['all','001']],['demo-utt','УТТ',['all','002','003']]]){
     await login(account,role);await waitEnabled('reportLoad');eq(await $('selectedLoad').isDisabled(),true);await $('reportLoad').click();await waitEnabled('reportSalon');
     eq(await $('reportSalon').locator('option').evaluateAll(a=>a.map(x=>x.value)),codes);await $('reportSalon').selectOption(codes.at(-1));await waitEnabled('reportSalon');eq(await $('report').locator('table').count(),1);
    }
    await login('demo-tm','ТМ');await empty('report');eq(await $('reportLoad').isDisabled(),true);await waitEnabled('monthLoad');await $('monthLoad').click();await waitEnabled('monthShop');eq(await $('monthReport').locator('tbody tr').count(),4);await $('monthShop').selectOption('201');await waitEnabled('monthShop');eq(await $('monthReport').locator('tbody tr').count(),3);
    await $('selectedLoad').click();await waitEnabled('selectedTab');eq(await $('selectedReport').locator('table').count(),11);eq(await $('selectedShop').locator('option').evaluateAll(a=>a.map(x=>x.value)),['','301','302']);
    await $('selectedShop').selectOption('302');await waitEnabled('selectedShop');eq(await $('selectedReport').locator('table').first().locator('tbody tr').count(),2);await $('selectedTab').selectOption('sim');await waitEnabled('selectedTab');eq(await $('selectedReport').locator('table').count(),5);eq(await $('selectedShop').inputValue(),'');
    eq(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),true);
    eq(await page.locator('button,select,input').evaluateAll(nodes=>nodes.every(el=>el.offsetHeight>=44&&el.offsetWidth>=44)),true);
    await page.screenshot({path:path.join(out,name+'-sim.png'),fullPage:true});
    await $('selectedTab').selectOption('summary');await waitEnabled('selectedTab');eq(await $('selectedReport').locator('table').count(),1);eq(await $('selectedReport').locator('tbody tr').count(),15);eq(await $('selectedShop').locator('option').evaluateAll(a=>a.map(x=>x.value)),['','401','402']);await $('selectedShop').selectOption('402');await waitEnabled('selectedShop');eq(await $('selectedReport').locator('tbody tr').count(),10);eq(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),true);
    eq(await page.locator('button,select,input').evaluateAll(nodes=>nodes.every(el=>el.offsetHeight>=44&&el.offsetWidth>=44)),true);
    await page.screenshot({path:path.join(out,name+'-summary.png'),fullPage:true});
    const readButton=$('accessRead');
    await readButton.focus();
    eq(await readButton.evaluate(el=>document.activeElement===el),true);
    if(name==='desktop')await page.keyboard.press('Enter');else await readButton.tap();
    await waitEnabled('accessIssue');await $('accessSection').selectOption('dayres');await $('accessShop').selectOption('fixture-a');await $('accessIssue').click();await waitEnabled('accessConfirm');eq(await $('monthLoad').isDisabled(),true);eq(await $('selectedLoad').isDisabled(),true);eq(await $('accessSummary').textContent().then(s=>s.includes('Тестовый сотрудник СП')),true);
    await $('accessCancel').click();await status('Подготовка отменена');eq(await $('accessConfirm').isDisabled(),true);
    await $('accessRead').click();await waitEnabled('accessIssue');await $('accessSection').selectOption('dayres');await $('accessShop').selectOption('fixture-a');await $('accessIssue').click();await waitEnabled('accessConfirm');await $('accessConfirm').click();await status('Тестовая запись подтверждена сервером');
    await $('accessRead').click();await waitEnabled('accessRevoke');await $('accessRevoke').click();await waitEnabled('accessConfirm');await $('accessConfirm').click();await status('Тестовая запись подтверждена сервером');await $('accessRead').click();await waitEnabled('accessIssue');eq(await $('accessRevoke').isDisabled(),true);
    await $('logout').click();await status('Тестовая сессия завершена');for(const id of ['report','monthReport','selectedReport'])await empty(id);eq(await $('accessData').textContent(),'');for(const id of ['reportLoad','monthLoad','selectedLoad','accessRead'])eq(await $(id).isDisabled(),true);
    // Real offline transitions. Observe the synthetic token only in memory.
    const responseFor=action=>page.waitForResponse(r=>r.url()===origin+'/api/staging'&&
      r.request().method()==='POST'&&r.request().postDataJSON().action===action);
    const api=async payload=>page.evaluate(async body=>{
      const r=await fetch('/api/staging',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
      const v=await r.json();return [r.status,v.error||v.data?.status||null];
    },payload);
    // Leave the document with a prepared change, then go back via real history.
    async function historyCheck(){
    const sessionResponse=responseFor('login');
    await login('demo-tm','ТМ');
    const {token:prior,retirement}=await (await sessionResponse).json();
    eq(/^[a-f0-9]{48}$/.test(retirement),true);
    eq(await api({action:'session',token:retirement}),[401,'invalid_session']);
    eq(await api({action:'access_read',token:retirement}),[401,'invalid_session']);
    await $('monthLoad').click();await waitEnabled('monthShop');
    await readButton.click();await waitEnabled('accessIssue');
    const prepared=responseFor('access_prepare');
    await $('accessIssue').click();await waitEnabled('accessConfirm');
    const confirmation=(await (await prepared).json()).data.confirmation;
    // The keepalive response may outlive its document. Observe completion
    // directly at the isolated server before checking its resulting state.
    const retired=new Promise(resolve=>{
      const done=status=>{clearTimeout(timer);app.server.off('request',observe);resolve(status)};
      const timer=setTimeout(()=>done('no logout received'),5000);
      function observe(req,res){
        if(req.method!=='POST'||req.url!=='/api/staging')return;
        let body='';
        req.on('data',chunk=>{body+=chunk});
        res.on('finish',()=>{if(body&&JSON.parse(body).action==='logout')done(res.statusCode)});
      }
      app.server.on('request',observe);
    });
    await page.goto(origin+'/staging/console.css');
    eq(await page.evaluate(()=>sessionStorage.getItem('staging.pendingExit')?.length),48);
    await page.goBack();
    eq(page.url(),origin+'/');
    await empty('monthReport');eq(await $('accessSummary').textContent(),'');
    eq(await $('accessData').textContent(),'');eq(await $('accessConfirm').isDisabled(),true);
    eq(await retired,200);
    await page.waitForFunction(()=>!sessionStorage.getItem('staging.pendingExit'));
    eq(await api({action:'session',token:prior}),[401,'invalid_session']);
    eq(await api({action:'access_commit',token:prior,confirmation,confirm:true}),[401,'invalid_session']);
    eq(await $('check').isDisabled(),true);eq(await $('pin').inputValue(),'');
    const replacement=responseFor('login');
    await login('demo-tm','ТМ');
    const current=(await (await replacement).json()).token;
    eq(await api({action:'access_commit',token:current,confirmation,confirm:true}),[200,'confirmation_required']);
    await readButton.click();await waitEnabled('accessIssue');
    eq(await $('accessRevoke').isDisabled(),true);
    await $('logout').click();await status('Тестовая сессия завершена');
    }
    await historyCheck();
    for(const action of ['logout','check']){
      const signed=responseFor('login');
      await login('demo-tm','ТМ');
      const old=(await (await signed).json()).token;
      await readButton.click();await waitEnabled('accessIssue');
      const draftResponse=responseFor('access_prepare');
      await $('accessIssue').click();await waitEnabled('accessConfirm');
      const draft=(await (await draftResponse).json()).data.confirmation;
      await context.setOffline(true);
      try{
        await $(action).click();await status('Локальный API недоступен');
        eq(await $('accessConfirm').isDisabled(),true);
        eq(await $('accessData').textContent(),'');eq(await $('accessSummary').textContent(),'');
      }finally{await context.setOffline(false)}
      const calls=[];
      const observe=r=>{if(r.url()===origin+'/api/staging'&&r.method()==='POST')calls.push(r.postDataJSON().action)};
      page.on('request',observe);
      await login('demo-utt','УТТ');page.off('request',observe);
      eq(calls,['logout','login']);
      eq(await api({action:'session',token:old}),[401,'invalid_session']);
      eq(await api({action:'access_commit',token:old,confirmation:draft,confirm:true}),[401,'invalid_session']);
      eq(await $('accessRead').isDisabled(),true);
      await $('logout').click();await status('Тестовая сессия завершена');
    }
    await historyCheck();
    eq(errors,[]);eq(external,[]);
   }finally{await context.close()}
  }
  // Real concurrent tabs in a shared browser context. Simulate a restored
  // document explicitly so this branch also runs when Chromium disables BFCache.
  for(const storage of ['normal','denied','quota']){
    const context=await browser.newContext({httpCredentials:{username:'staging',password}});
    try{
      const primary=await context.newPage(),peer=await context.newPage(),errors=[];
      for(const page of [primary,peer]){
        page.on('pageerror',e=>errors.push(e.message));
        page.on('request',r=>{if(!r.url().startsWith(origin+'/'))errors.push('external')});
      }
      await primary.addInitScript(mode=>{
        if(mode==='denied')Object.defineProperty(window,'sessionStorage',{get(){throw new DOMException('Denied','SecurityError')}});
        if(mode==='quota')Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError')};
      },storage);
      const signIn=async page=>{
        await page.goto(origin+'/');
        await page.selectOption('#account','demo-tm');await page.fill('#pin','0000');
        const response=page.waitForResponse(r=>r.url()===origin+'/api/staging'&&r.request().postDataJSON().action==='login');
        await page.click('#login');
        const v=await (await response).json();
        await page.click('#accessRead');await page.click('#accessIssue');
        await page.waitForFunction(()=>!document.getElementById('accessConfirm').disabled);
        return v.token;
      };
      const [old,other]=await Promise.all([signIn(primary),signIn(peer)]);
      eq(old!==other,true);
      const session=async token=>peer.evaluate(async token=>(await fetch('/api/staging',{
        method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'session',token})})).status,token);
      await context.setOffline(true);
      const failed=primary.waitForEvent('requestfailed',{predicate:r=>r.url()===origin+'/api/staging'});
      await primary.evaluate(()=>dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));
      await failed;
      await primary.evaluate(()=>dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
      eq(await primary.isDisabled('#accessConfirm'),true);eq(await primary.textContent('#accessSummary'),'');
      eq(await peer.isEnabled('#accessConfirm'),true);
      eq(await peer.evaluate(()=>sessionStorage.getItem('staging.pendingExit')),null);
      const resumed=primary.waitForResponse(r=>r.url()===origin+'/api/staging'&&r.request().postDataJSON().action==='logout',
        {timeout:5000}).catch(()=>null);
      await context.setOffline(false);
      eq((await resumed)?.status(),200);
      eq(await session(old),401);eq(await session(other),200);
      eq(await peer.isEnabled('#accessConfirm'),true);
      await peer.click('#accessCancel');await peer.waitForFunction(()=>document.getElementById('accessConfirm').disabled);
      await peer.click('#logout');await peer.waitForFunction(()=>document.getElementById('status').textContent.includes('завершена'));
      eq(await session(other),401);eq(errors,[]);
    }finally{await context.close()}
  }
  // Race two independent browser sessions against the same SQLite revision.
  {
    const context=await browser.newContext({httpCredentials:{username:'staging',password}});
    try{
      const pages=await Promise.all([context.newPage(),context.newPage()]);
      const click=async(page,id,action)=>{
        const result=page.waitForResponse(r=>r.url()===origin+'/api/staging'&&r.request().postDataJSON().action===action);
        await page.click('#'+id);
        return (await (await result).json()).data;
      };
      const read=page=>click(page,'accessRead','access_read');
      const issue=page=>click(page,'accessIssue','access_prepare');
      const commit=page=>click(page,'accessConfirm','access_commit');
      const initial=await Promise.all(pages.map(async(page,i)=>{
        await page.goto(origin+'/');await page.selectOption('#account','demo-tm');
        await page.fill('#pin','0000');await page.click('#login');
        const record=await read(page);
        await page.selectOption('#accessShop',i?'fixture-b':'fixture-a');
        return record;
      }));
      eq(initial[0],initial[1]);
      const start=initial[0].revision;
      const drafts=await Promise.all(pages.map(issue));
      for(const d of drafts)eq(d.summary.revision,start);
      const results=await Promise.all(pages.map(commit));
      eq(results.map(r=>r.status).sort(),['conflict','verified']);
      const index=results.findIndex(r=>r.status==='verified');
      const winner=pages[index],loser=pages[1-index];
      for(const page of pages){
        await page.waitForFunction(()=>!document.getElementById('accessRead').disabled);
        eq(await page.isDisabled('#accessConfirm'),true);
        eq(await page.textContent('#accessSummary'),'');
      }
      const after=await Promise.all(pages.map(read));
      eq(after[0],after[1]);eq(after[0].revision,start+1);
      eq(after[0].history.slice(0,-1),initial[0].history);
      eq(after[0].grant.shopKeys,[index?'fixture-b':'fixture-a']);
      eq((await click(winner,'accessRevoke','access_prepare')).summary.revision,start+1);
      eq((await commit(winner)).revision,start+2);
      // The other tab still displays the active grant from the previous revision.
      const stale=await issue(loser);
      eq(stale.status,'conflict');eq(Object.hasOwn(stale,'confirmation'),false);
      await loser.waitForFunction(()=>document.getElementById('status').textContent.includes('Запись изменилась'));
      await loser.waitForFunction(()=>!document.getElementById('accessRead').disabled);
      eq(await loser.isDisabled('#accessConfirm'),true);
      eq(await loser.isDisabled('#accessIssue'),true);
      const fresh=await read(loser);
      await loser.waitForFunction(r=>document.getElementById('status').textContent==='Доступ проверен. Версия '+r,start+2);
      eq(fresh.revision,start+2);eq(fresh.grant.revoked,true);
      eq((await issue(loser)).summary.revision,start+2);
      eq((await commit(loser)).revision,start+3);
      const final=await read(winner);
      eq(final.history.slice(start).map(x=>x.action),['issue','revoke','issue']);
      eq(final.revision,start+3);eq(final.affectsPermissions,false);
      await Promise.all(pages.map(page=>click(page,'logout','logout')));
    }finally{await context.close()}
  }
  // Populate the remaining fixture history via the actual HTTP writer.
  {
    const context=await browser.newContext({httpCredentials:{username:'staging',password}});
    try{
      const page=await context.newPage(),errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      page.on('request',r=>{if(!r.url().startsWith(origin+'/'))errors.push('external')});
      await page.goto(origin+'/');await page.selectOption('#account','demo-tm');await page.fill('#pin','0000');
      await page.click('#login');await page.waitForFunction(()=>!document.getElementById('accessRead').disabled);
      const revision=await page.evaluate(async()=>{
        const post=async body=>{
          const r=await fetch('/api/staging',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
          if(!r.ok)throw Error('fixture request failed');return r.json();
        };
        const {token}=await post({action:'login',login:'demo-tm',pin:'0000'});
        const input={action:'issue',target:'fixture-sp',until:Date.now()+86400000,sections:['dayres'],shopKeys:['fixture-a']};
        try{
          let rev=(await post({action:'access_read',token})).data.revision;
          while(rev<38){
            const d=(await post({action:'access_prepare',token,input})).data;
            if(d.status!=='confirmation_required')throw Error('prepare failed');
            const r=(await post({action:'access_commit',token,confirmation:d.confirmation,confirm:true})).data;
            if(r.status!=='verified'||r.revision!==rev+1)throw Error('commit failed');
            rev=r.revision;
          }
          return rev;
        }finally{await post({action:'logout',token})}
      });
      eq(revision,38);
      for(const rev of [38,39,40]){
        await page.click('#accessRead');
        await page.waitForFunction(r=>document.getElementById('accessData').querySelectorAll('li').length===r,rev);
        for(const width of [320,390,1440]){
          await page.setViewportSize({width,height:844});
          for(const scheme of ['light','dark']){
            await page.emulateMedia({colorScheme:scheme});
            for(const id of ['accessIssue','accessSection','accessShop'])eq(await page.isDisabled('#'+id),rev>=39);
            eq(await page.isDisabled('#accessRevoke'),rev===40);
            eq(await page.isEnabled('#accessRead'),true);
            eq(await page.isDisabled('#accessConfirm'),true);
            eq(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),true);
            eq(await page.locator('button,select,input').evaluateAll(nodes=>nodes.every(el=>el.offsetWidth>=44&&el.offsetHeight>=44)),true);
          }
          if(rev>=39){
            const note=rev===39?'зарезервирована':'История заполнена';
            eq((await page.textContent('#accessData')).includes(note),true);
            await page.locator('#accessIssue').scrollIntoViewIfNeeded();
            eq(await page.locator('#accessData > p:last-child').evaluate(el=>{
              const rect=el.getBoundingClientRect();return rect.top>=0&&rect.bottom<=innerHeight;
            }),true);
            await page.screenshot({path:path.join(out,'history-'+rev+'-'+width+'.png')});
          }
        }
        if(rev<40){
          const id=rev===38?'accessIssue':'accessRevoke';
          await page.focus('#'+id);eq(await page.evaluate(()=>document.activeElement.id),id);
          await page.keyboard.press('Enter');await page.waitForFunction(()=>!document.getElementById('accessConfirm').disabled);
          await page.click('#accessConfirm');await page.waitForFunction(()=>document.getElementById('status').textContent.includes('подтверждена сервером'));
        }
      }
      eq(errors,[]);
    }finally{await context.close()}
  }
  await app.close();
  app=create({password,monthFixture:'eleven'});
  const network=await app.listen();
  for(const width of [320,390,1440]){
   const context=await browser.newContext({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500,
     httpCredentials:{username:'staging',password}});
   const page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.on('request',req=>{if(!req.url().startsWith(network+'/'))errors.push('external request')});
   const ready=()=>page.waitForFunction(()=>!document.getElementById('monthShop').disabled&&
     document.querySelectorAll('#monthReport tbody tr').length>0);
   try{
    await page.goto(network+'/');
    await page.selectOption('#account','demo-tm');await page.fill('#pin','0000');
    await page.click('#login');await page.click('#monthLoad');await ready();
    eq(await page.locator('#monthShop option').count(),12);
    eq(await page.locator('#monthReport tbody tr').count(),12);
    eq(await page.locator('#monthReport p').first().textContent().then(t=>t.includes('10.12.2026')),true);
    eq(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),true);
    eq(await page.locator('#monthReport tbody tr').last().locator('td').allTextContents(),
      ['Итого по выбору','—','590','51','18/110','—','—','—']);
    await page.screenshot({path:path.join(out,'eleven-'+width+'.png'),fullPage:true});
    await page.selectOption('#monthShop','511');await ready();
    eq(await page.locator('#monthReport tbody tr').count(),3);
    eq(await page.locator('#monthReport tbody tr').first().locator('td').allTextContents(),
      ['Демо Сеть 11','—','—','10','2/10','—','—','—']);
    await page.selectOption('#monthMetric','sim');await ready();
    eq(await page.locator('#monthReport tbody tr').first().locator('td').nth(3).textContent(),'43');
    await page.selectOption('#monthShop','501');await ready();
    eq(await page.locator('#monthReport tbody tr').first().locator('td').nth(1).textContent(),'0');
    await page.click('#logout');
    await page.waitForFunction(()=>!document.querySelector('#monthReport table'));
    eq(await page.locator('#monthReport').textContent(),'');
    eq(errors,[]);
   }finally{await context.close()}
  }
  return n;
 }finally{if(browser)await browser.close();if(app)await app.close();await fs.rm(directory,{recursive:true,force:true})}
}
if(require.main===module)run().then(n=>console.log('PASS '+n+' real Chromium staging assertions')).catch(e=>{console.error(e);process.exitCode=1});
module.exports={run};
