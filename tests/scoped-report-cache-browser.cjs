const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
(async()=>{
 const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png'};
 const srv=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
 if(!f.startsWith(root+'/'))throw Error();res.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));const loc='http://127.0.0.1:'+srv.address().port+'/';
 const b=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{
 for(const width of [1440,390]){
  const c=await b.newContext({viewport:{width,height:820},hasTouch:width<600,reducedMotion:'reduce',serviceWorkers:'block'});await c.route('**/*',r=>r.request().url().startsWith(loc)?r.continue():r.abort());
  await c.addInitScript(()=>{for(const [k,v] of Object.entries({ny:'0',demoMode:'1',demoName:'ТМ Демо',demoRole:'manager',login:'тм демо',token:'demo','rp:recon':'Legacy old user','rp:cards':'Legacy old user'}))localStorage.setItem(k,v);});
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));await p.goto(loc,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>DATA?.canLinks&&GATE_DONE);await p.locator('#siteBoot .sl-screen').waitFor({state:'hidden'});
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.evaluate(()=>{const transport=api;window.held=[];window.reportCalls=[];
   api=(q,o)=>{
    if(q.action==='cards_get'||q.action==='recon_get'){
      reportCalls.push([q.action,Boolean(q.fresh),q.by,q.own]);return new Promise((ok,no)=>held.push(type=>type==='network'?no(new Error('offline')):type==='forbidden'||type==='auth'?ok({error:type}):ok(transport(q,o))));
    }
    return transport(q,o);
   };
   window.go=tab=>{if(tab==='reports')RPT='recon';setTab(tab);};
  });
  const held=n=>p.waitForFunction(n=>held.length===n,n);
  const go=t=>p.evaluate(t=>go(t),t);
  const release=x=>p.evaluate(x=>held.shift()(x),x);
  assert.equal(await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('rp:')).length),0);
  for(const [tab,id,selector] of [['cards','cards','.rp-cap'],['reports','recon','.recon-view']]){
    const body=p.locator(tab==='reports'?'#rpBody':'#m-cards'), content=body.locator(selector), loading=body.locator('[data-sl-report="'+id+'"]');
    const warning=body.locator('[data-scoped-report-feedback]'), retry=warning.getByRole('button',{name:'Повторить'});
    await go(tab);await loading.waitFor();await held(1);await release('ok');await content.first().waitFor();
    assert.equal(await p.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('rp:'))),false);
    await go('results');await go(tab);await held(1);await content.first().waitFor();assert.equal(await loading.isVisible(),false);
    await release('network');await warning.getByText('последней успешной загрузки:',{exact:false}).waitFor();assert.ok(await warning.locator('time').getAttribute('datetime'));
    if(tab==='reports'){const filter=body.locator('[data-rc-select]');await filter.selectOption({index:1});await warning.waitFor();}
    await retry.click();await held(1);assert.equal(await p.evaluate(()=>reportCalls.at(-1)[1]),true);await release('ok');await warning.waitFor({state:'detached'});
    await go('results');await go(tab);await held(1);await release('forbidden');
    await warning.getByText('Нет доступа к отчёту.').waitFor();assert.equal(await content.count(),0);assert.equal(await warning.locator('time').count(),0);
    await retry.click();await held(1);await loading.waitFor();await release('ok');await content.first().waitFor();
    await p.evaluate(t=>{DATA={...DATA,accessRevision:'revised-'+t};go('results');go(t);},tab);
    await loading.waitFor();await held(1);assert.equal(await content.count(),0);await release('network');await warning.getByText('Нет связи.',{exact:false}).waitFor();
  }
  await p.evaluate(()=>{DATA={...DATA,guest:{sections:['cards'],until:new Date(Date.now()+2200).toISOString()}};go('g_cards');});
  await held(1);await release('ok');await p.locator('#m-cards .rp-cap').first().waitFor();
  await p.locator('#m-cards').getByText('Гостевой доступ к отчёту закончился.').waitFor();
  assert.equal(await p.locator('#m-cards .rp-cap').count(),0);
  await p.evaluate(()=>{GV=false;go('results');go('cards');});await held(1);await release('ok');await p.locator('#m-cards .rp-cap').first().waitFor();
  await go('results');await go('cards');await held(1);await release('auth');await p.locator('#app').waitFor({state:'hidden'});
  assert.equal(await p.evaluate(()=>scopedReportCache.size),0);
  assert.deepEqual(error,[]);
  console.log('PASS',width,'ignore and purge persistent data, session reuse, stale timestamp and inline retry, recon filter, forbidden/reset/auth, guest expiry');
  await c.close();
 }
 }finally{await b.close();await new Promise(r=>srv.close(r));}
})().catch(err=>{console.error(err);process.exit(1);});
