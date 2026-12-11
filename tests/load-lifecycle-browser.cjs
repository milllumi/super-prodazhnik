const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
(async()=>{
  const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'};
  const server=http.createServer(async(req,res)=>{try{
    const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
    if(!f.startsWith(root+'/'))throw Error();
    res.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));
  }catch{res.statusCode=404;res.end();}});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
  const b=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM}:{}),args:['--no-sandbox']});
  try {
    for(const [width,role,preset,motion] of [[1440,'tm','classic','no-preference'],[390,'manager','pixel','reduce']]){
      const c=await b.newContext({viewport:{width,height:820},reducedMotion:motion,serviceWorkers:'block'});
      await c.addInitScript(()=>localStorage.setItem('ny','0'));
      await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
      const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
      await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
      await p.locator('#btnIntranet').click();await p.locator('[data-demo="'+role+'"]').click();
      await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
      await p.locator('.sl-screen').waitFor({state:'hidden'});
      if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
      await p.evaluate(pre=>{
        store.set(themeKey(),JSON.stringify({pre,layout:true}));themeLoad();
        window.deferred={};window.hold=new Set();const native=api;
        api=(data,opt)=>hold.has(data.action)?new Promise((good,bad)=>{
          (deferred[data.action]||=[]).push((value)=>value==='reject'?bad(Error('fixture network')):value==='real'?good(native(data,opt)):good(value));
        }):native(data,opt);
        window.resume=(action,value)=>deferred[action]?.shift()?.(value);
      },preset);
      const visit=async k=>await p.evaluate(k=>{scrollTo(0,0);setTab(k);},k);
      const waiting=k=>p.locator('[data-sl-report="'+k+'"]:visible');
      const release=async(action,value)=>{await p.waitForFunction(k=>deferred[k]?.length,action);await p.evaluate(([action,value])=>resume(action,value),[action,value]);};
      await visit('forecast');assert.equal(await waiting('forecast').count(),0);
      if(role==='tm'){
        await p.evaluate(()=>{hold.add('tm_sheets');hold.add('tm_report');});
        await visit('tmbonus');await waiting('tmbonus').waitFor();
        await release('tm_sheets',{error:'no_kpi'});
        assert.equal(await waiting('tmbonus').isVisible(),true,'API waits until independent VMR settles');
        await release('tm_report',{grid:[]});
        await waiting('tmbonus').waitFor({state:'hidden'});
        await p.locator('#tmApp').getByText('Данные не загружены.').waitFor();
        assert.equal(await p.locator('#tmRef').isEnabled(),true);
        await p.evaluate(()=>{DATA.summary=undefined;DAYMODE='month';DYP.full=false;});
        await visit('dayres');assert.equal(await waiting('dayres').count(),0,'Collapsed optional report never blocks available content');
        await p.locator('.dy-full summary').click();await waiting('dayres').waitFor();
        await release('tm_report','reject');
        await p.locator('#dayMonth button').getByText('Повторить').click();await waiting('dayres').waitFor();
        await release('tm_report',{error:'no_data'});
        await waiting('dayres').waitFor({state:'hidden'});
        await p.locator('#dayMonth').getByText('Не удалось загрузить полный отчёт за месяц.').waitFor();
      }else{
        await p.evaluate(()=>{
          window.Chart=undefined;
          window.chartReject=null;
          lib=()=>new Promise((_resolve,reject)=>{chartReject=reject;});
        });
        await visit('bonus');await waiting('calc').waitFor();
        assert.equal(await p.locator('#calc').isVisible(),false);
        await p.evaluate(()=>chartReject(Error('fixture library failed')));
        await waiting('calc').waitFor({state:'hidden'});
        await p.locator('#m-bonus [data-calc-pending] button').click();await waiting('calc').waitFor();
        await p.evaluate(()=>chartReject(Error('fixture library failed')));
        await waiting('calc').waitFor({state:'hidden'});
        assert.equal(await p.locator('#m-bonus [data-calc-pending] button').isVisible(),true);
      }
      await p.evaluate(()=>{NEWS=null;NEWS_REQ=null;hold.add('news_list');});
      await visit('news');await waiting('news').waitFor();
      await release('news_list','reject');await waiting('news').waitFor({state:'hidden'});
      await p.locator('#newsView').getByRole('button',{name:'Повторить'}).click();
      await waiting('news').waitFor();
      assert.equal(await waiting('news').getAttribute('data-sl-progress'),null,'A cold retry uses the same pane as opening the report');
      await release('news_list',{items:[]});
      assert.equal(await p.locator('.sl-screen').isVisible(),false);
      // Detached/reparented reports and stale completions must not retain progress or busy state.
      const lifecycle=await p.evaluate(async()=>{
        const tick=()=>new Promise(r=>setTimeout(r,0)), loader=SiteBootLoader;
        const outer=document.createElement('div'), moved=document.createElement('div'), target=document.createElement('section');
        outer.append(target);document.body.append(outer,moved);
        const read=()=>[target.getAttribute('aria-busy'),target.querySelectorAll('[data-sl-progress]').length];
        try{
          target.setAttribute('aria-busy','false');
          const endOld=loader.track(target,'reports'), initial=read();
          const endNew=loader.track(target,'reports');endOld();const replaced=read();
          moved.append(target);await tick();const reparent=read();
          moved.remove();await tick();const detached=read();
          endNew();document.body.append(target);
          const endThird=loader.track(target,'reports');target.innerHTML='<p>Loaded</p>';await tick();const redraw=read();endThird();
          target.remove();const endDetached=loader.track(target,'reports');const neverMounted=read();endDetached();
          return {initial,replaced,reparent,detached,redraw,neverMounted};
        }finally{outer.remove();moved.remove();target.remove();}
      });
      assert.deepEqual(lifecycle,{initial:['true',1],replaced:['true',1],reparent:['true',1],detached:['false',0],redraw:['false',0],neverMounted:['false',0]});
      assert.deepEqual(error,[]);
      console.log('PASS',role,width,preset,motion,'forecast instant, news reject/retry, '+(role==='tm'?'TM bonus both sources and Day full report':'calculator dependency/retry'));
      await c.close();
    }

    const c=await b.newContext({viewport:{width:390,height:820},serviceWorkers:'block'});
    await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
    await c.addInitScript(()=>{
      localStorage.setItem('ny','0');localStorage.setItem('login','fixture');localStorage.setItem('token','fixture-token');
      const native=window.fetch;
      window.fetch=(url,options)=>{
       const body=options?.body&&JSON.parse(options.body); if(!body?.action)return native(url,options);
       if(body.action==='data')return new Promise((_res,rej)=>options.signal.addEventListener('abort',()=>{window.abortCount=(window.abortCount||0)+1;rej(new DOMException('fixture aborted','AbortError'));},{once:true}));
       return Promise.resolve(new Response(JSON.stringify({items:[]})));
      };
    });
    const p=await c.newPage();await p.clock.install();
    await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
    await p.locator('.sl-screen').waitFor();
    await p.clock.fastForward(12020);
    await p.locator('#loading [data-sl-report=boot]').waitFor();
    assert.equal(await p.locator('#app').getAttribute('inert'),null);
    assert.equal(await p.locator('.sl-screen').isVisible(),false);
    await p.clock.fastForward(48100);
    await p.locator('#loading').getByRole('button',{name:'Повторить загрузку'}).waitFor();
    assert.equal(await p.evaluate(()=>window.abortCount),1);
    await p.locator('#loading button').click();
    await p.locator('#loading [data-sl-report=boot]').waitFor();
    assert.equal(await p.locator('.sl-screen').isVisible(),false,'Valid retry uses in-flow status');
    await c.close();
    console.log('PASS cold watchdog yields to branded inline, transport deadline aborts read, durable explicit retry');
  } finally {await b.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1);});
