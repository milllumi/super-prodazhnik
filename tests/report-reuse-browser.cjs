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
  await c.addInitScript(()=>{for(const [k,v] of Object.entries({ny:'0',demoMode:'1',demoName:'ТМ Демо',demoRole:'manager',login:'тм демо',token:'demo'}))localStorage.setItem(k,v);});
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));await p.goto(loc,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>DATA?.canLinks&&GATE_DONE);await p.locator('#siteBoot .sl-screen').waitFor({state:'hidden'});
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.evaluate(()=>{const transport=api;window.held=[];window.reportCalls=[];window.pivotCalls=0;
   api=(q,o)=>{if(q.action==='data')pivotCalls++;
    if(q.action==='tm_report'&&q.name==='details'){
      reportCalls.push([q.name,Boolean(q.fresh)]);return new Promise((ok,no)=>held.push(type=>type==='network'?no(new Error('offline')):type==='forbidden'?ok({error:'forbidden'}):ok(transport(q,o))));
    }
    return transport(q,o);
   };
   window.go=tab=>{if(tab==='reports')RPT='details';setTab(tab);};
  });
  const held=n=>p.waitForFunction(n=>held.length===n,n);
  const go=t=>p.evaluate(t=>go(t),t);
  const release=x=>p.evaluate(x=>held.shift()(x),x);
  const body=p.locator('#rpBody'),loading=body.locator('[data-sl-report="details"]'), meta=body.locator('.rp-meta');
  await go('reports');await loading.waitFor();await held(1);await release('ok');await meta.waitFor();
  await go('results');await go('reports');await held(1);assert.equal(await loading.isVisible(),false);await meta.waitFor();
  const marker=await body.locator('.sd-card').count();assert.ok(marker>0);
  // An identical request still in flight is shared between repeated navigation events.
  await go('results');await go('reports');await held(1);assert.equal(await p.evaluate(()=>reportCalls.length),2);
  await release('network');await body.getByText('Не удалось обновить, показаны последние загруженные данные').waitFor();
  await p.evaluate(()=>loadReports(true));await held(1);await meta.waitFor();assert.equal(await p.evaluate(()=>reportCalls.at(-1)[1]),true);
  await release('ok');await body.locator('[data-rp-network]').waitFor({state:'detached'});
  await go('results');await go('reports');await held(1);await release('forbidden');
  await body.getByText('Не удалось загрузить лист (forbidden)').waitFor();assert.equal(await meta.count(),0);
  await go('results');await go('reports');await loading.waitFor();await release('ok');await meta.waitFor();
  // A role/access revision change does not reuse any earlier snapshot.
  await p.evaluate(()=>{DATA={...DATA,accessRevision:'revised'};go('results');go('reports');});
  await loading.waitFor();await held(1);await release('ok');await meta.waitFor();
  const n=await p.evaluate(()=>pivotCalls);
  await go('pivot');await p.locator('#m-pivot h1').getByText('Сводная таблица').waitFor();
  assert.equal(await p.evaluate(()=>pivotCalls),n);
  await p.evaluate(()=>loadPivot(true));await p.waitForFunction(n=>pivotCalls>n,n);
  await p.locator('#m-pivot h1').getByText('Сводная таблица').waitFor();
  assert.deepEqual(error,[]);
  console.log('PASS',width,'first load, reuse during revalidation, shared request, offline warning, force, denied, access scope, pivot');
  await c.close();
 }
 }finally{await b.close();await new Promise(r=>srv.close(r));}
})().catch(err=>{console.error(err);process.exit(1);});
