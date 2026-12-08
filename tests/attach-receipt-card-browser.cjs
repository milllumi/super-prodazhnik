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
 for(const [width,role,pref,skin] of [[1440,'tm','light','renewed'],[390,'tm','dark','renewed'],[320,'manager','light','classic'],[390,'seller','dark','renewed']]){
  const c=await browser.newContext({viewport:{width,height:900},colorScheme:pref,reducedMotion:'reduce',serviceWorkers:'block'});
  await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="'+role+'"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.locator('#btnTheme').click();await p.locator('#themeLayout').setChecked(skin==='renewed');if(skin==='renewed')await p.locator('#thSchemeSelect').selectOption(pref);
  await p.locator('#thX').click();
  await p.evaluate(async()=>{
    const mine=ROLE==='seller',isTm=DATA.roleTitle==='ТМ', salon='КЗН Тестовая БЛН', other='Тестовая МТС',
      row=(c,d,s=salon,m='Руководитель А')=>({c,d,s,e:DATA.name,m:isTm?m:'',h:12,mi:20,ph:{n:'Смартфон '+c,k:13000,q:1},it:[],p:'карта'});
    const eligible=row('match','07.12.2026');
    const notEligible=row('not-authorized','08.12.2026');
    const otherRow=row('other','05.12.2026',other,'Руководитель Б');
    const withAddon=row('addon','06.12.2026');withAddon.it=[{c:'case',n:'Чехол',q:1,k:300}];
    const checks=[eligible,notEligible,otherRow,withAddon,...Array.from({length:72},(_,i)=>row('more-'+i,'02.12.2026'))];
    const id=x=>JSON.stringify([x.c,x.s,x.d]);
    const task1={...eligible,s:salon.toUpperCase()};
    task1.id=id(task1);
    const taskOnly={...row('match','28.11.2026'),s:salon};
    taskOnly.id=id(taskOnly);
    window.expectedTask=task1.id;window.extraTask=taskOnly.id;window.requests=[];
    const report={...attBuild(checks),scope:mine?'me':isTm?'all':'tt',taskScope:mine?'me':'tt',taskBound:true,canConfirm:isTm,taskChecks:[task1,taskOnly],taskComments:{}};
    const old=api;
    api=async(body,opts)=>{
      if(body.action==='attach')return report;
      if(body.action==='attach_tasks')return report;
      if(body.action==='att_comment'){
        requests.push({check:body.check,text:body.text});
        return {ok:true,comment:{ok:false,text:body.text,by:'Демо',role:'Демо',at:'09.12.2026 10:00'}};
      }
      return old(body,opts);
    };
    ATTR=null;setTab('attach');
  });
  const host=p.locator(role==='seller'?'#attc':'#m-attach');
  const card=host.locator('[data-att-receipts]');await card.waitFor();
  const week=card.locator('[data-at-list-filter=listWeek]'), mgr=card.locator('[data-at-list-filter=listMgr]'), rows=card.locator('.at-ck'), more=card.locator('[data-receipt-show-more]');
  assert.equal(await mgr.count(),role==='tm'?1:0);
  assert.ok(await week.locator('option[value="2026-11-23"]').count());
  assert.equal(await rows.count(),skin==='renewed'?5:60);
  await more.click();assert.equal(await rows.count(),skin==='renewed'?15:76);
  const old=await p.evaluate(()=>ATTR.tot.n);
  await week.selectOption('2026-12-07');assert.equal(await rows.count(),2);
  assert.equal(await p.evaluate(()=>ATTR.tot.n),old);assert.equal(await p.evaluate(()=>ATT_UI.wk),'');
  if(role==='tm'){await mgr.selectOption('name:руководитель б');assert.equal(await rows.count(),0);await mgr.selectOption('');}
  const bad=card.locator('.at-receipt-row').filter({hasText:'Смартфон not-authorized'});
  assert.equal(await bad.locator('[data-at-comment-key]').count(),0);
  await bad.locator('[data-atc]').click();assert.equal(await p.locator('#atqT').count(),0);await p.locator('#atqX').click();
  const good=card.locator('.at-receipt-row').filter({hasText:'Смартфон match'});
  assert.equal(await good.locator('[data-at-comment-key]').count(),1);
  await good.locator('[data-at-comment-key]').click();await p.locator('#atq .receipt-reason-trigger').click();await p.locator('#atq [data-reason-code=refuse]').click();await p.locator('#atqT').fill('Причина для тестового чека');await p.locator('#atqSend').click();
  await p.locator('#atq').getByText('Причина для тестового чека',{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>requests[0].check),await p.evaluate(()=>expectedTask));await p.locator('#atqX').click();
  assert.equal(await good.locator('[data-at-comment-key]').count(),role==='tm'?1:0);
  await week.selectOption('2026-11-23');await card.locator('[data-atf=pending]').click();
  assert.equal(await rows.count(),1);
  await card.locator('[data-at-comment-key]').click();await p.locator('#atq .receipt-reason-trigger').click();await p.locator('#atq [data-reason-code=refuse]').click();await p.locator('#atqT').fill('Отдельное задание другой даты');await p.locator('#atqSend').click();
  await p.locator('#atq').getByText('Отдельное задание другой даты',{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>requests[1].check),await p.evaluate(()=>extraTask));await p.locator('#atqX').click();
  assert.equal(await rows.count(),0);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'width '+width);
  assert.deepEqual(error,[]);
  console.log('PASS',width,role,skin,'receipt-only weeks/RTT, exact canonical comments, tasks-only record and complete pagination');
  await c.close();
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
