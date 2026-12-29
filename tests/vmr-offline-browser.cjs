const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname,'..');
const MIME = {'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'};
(async()=>{
  const server=http.createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,'http://127.0.0.1');
      const f=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
      if(!f.startsWith(root+path.sep))throw Error('test server path');
      res.setHeader('content-type',MIME[path.extname(f)]||'application/octet-stream');
      let body=await fs.readFile(f);
      // The dependency on the external push library is immaterial to offline shell tests.
      if(url.pathname==='/sw.js')body=String(body).replace(/^try \{ importScripts.*\n/,'');
      res.end(body);
    }catch(_){res.writeHead(404).end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {}),args:['--no-sandbox']});
  try{
    const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,colorScheme:'dark',reducedMotion:'reduce'});
    let serverData, dataReads=0, retries=[], commits=new Map();
    await c.route('**/*',async r=>{
      const url=r.request().url();
      if(url.startsWith(origin+'/'))return r.continue();
      if(!/^https:\/\/script\.google\.com\/macros\//.test(url))return r.abort();
      const p=r.request().postDataJSON(); let payload={};
      const items=Array.from(commits.values());
      if(p.action==='data'){dataReads++;payload=serverData;}
      else if(p.action==='news_list' || p.action==='notif_list')payload={items:[]};
      else if(p.action==='vmr_manual_get')payload={items,canSend:true,key:'test manager',tm:false,shops:serverData.salons.map(x=>x.name)};
      else if(p.action==='vmr_manual_save'){
        retries.push(p);
        if(!commits.has(p.requestId)){
          commits.set(p.requestId,{...p, id:'confirmed', mine:true, key:'test manager', score:100});
          return r.abort('connectionreset'); // accepted write, deliberately lost response
        }
        payload={ok:true,duplicate:true};
      }
      return r.fulfill({json:payload,headers:{'Access-Control-Allow-Origin':'*'}});
    });
    const p=await c.newPage(), errors=[];
    p.on('pageerror',e=>errors.push(e.stack));
    await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
    await p.locator('#btnIntranet').click();
    await p.locator('[data-demo="manager"]').click();
    await p.waitForFunction(()=>DATA?.roleTitle==='РТТ');
    serverData=await p.evaluate(()=>DATA);
    await p.evaluate(()=>{localStorage.removeItem('demoMode');localStorage.setItem('token','fixture-token');localStorage.setItem('login','test manager');localStorage.setItem('theme:test manager',JSON.stringify({pre:'classic',layout:true}));});
    await p.reload({waitUntil:'load'});
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await p.waitForFunction(()=>DATA?.roleTitle==='РТТ');
    await p.locator('#mnav [data-mt="__tasks"]').click();
    await p.locator('#tasksModal [data-tk="vmr"]').click();
    await p.locator('#tkDoVmr').click();
    await p.locator('[data-mv="1"][data-v="1"]').click();
    await p.locator('#mvmCm').fill('Работа в режиме плохой связи');
    await p.locator('#mvmLocalState').getByText(/Черновик/).waitFor();
    assert.equal(await p.evaluate(()=>JSON.stringify(mvmRecord()).includes('fixture-token')),false);
    await c.setOffline(true);
    await p.waitForFunction(()=>!navigator.onLine);
    await p.locator('#mvmSave').click();
    await p.locator('#mvmLocalState').getByText(/Ожидает отправки/).waitFor();
    assert.equal(commits.size,0);
    await p.reload({waitUntil:'domcontentloaded'});
    await p.locator('#mvmOfflineBanner [data-mvm-open]').click();
    assert.equal(await p.locator('#mvmCm').inputValue(),'Работа в режиме плохой связи');
    assert.equal(await p.locator('#mvmFields').evaluate(el=>el.inert),true);
    assert.equal(retries.length,0);
    const readsBeforeReconnect=dataReads;
    await c.setOffline(false);
    await p.waitForFunction(()=>mvmRecord()?.state==='pending' && !MVM_SEND);
    await p.waitForFunction(()=>/Подтверждения сервера пока нет/.test(document.querySelector('#mvmLocalState')?.textContent||''));
    assert.equal(retries.length,1);
    await p.locator('#mvmSave').click();
    await p.locator('#mvmOfflineBanner [data-mvm-status]').getByText(/Принят/).waitFor();
    assert.equal(commits.size,1);
    assert.equal(retries.length,2);
    assert.equal(retries[0].requestId,retries[1].requestId);
    assert.equal(await p.locator('#mvmFields').count(),0);
    assert.equal(await p.evaluate(()=>mvmRecord()),null);
    // РТТ has no manual site refresh; wait for the real online transition to rehydrate.
    await p.waitForFunction(()=>DATA?.roleTitle==='РТТ');
    assert.ok(dataReads>readsBeforeReconnect,'reconnect must fetch scoped data anew');
    assert.equal(await p.locator('#btnRefresh').isVisible(),false,'РТТ must not see the ТМ-only refresh');
    assert.equal(await p.locator('#btnRefresh').isDisabled(),true,'РТТ must not invoke the ТМ-only refresh');
    await p.locator('#mnav [data-mt="__tasks"]').click();
    await p.locator('#tasksModal [data-tk="vmr"]').click();
    await p.locator('#tkDoVmr').click();
    await p.locator('#mvmCm').fill('Не показывать после выхода');
    await p.locator('#mvmX').click();
    await p.locator('#btnLogout').click();
    assert.equal(await p.evaluate(()=>sessionStorage.getItem('super-prodazhnik:vmr-draft:v1')),null);
    assert.deepEqual(errors,[]);
    console.log('PASS 390px offline reload via cached shell, pending state, reconnect, lost acknowledgment, one commit, logout cleanup');
    await c.close();
  }finally{await browser.close(); await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exitCode=1;});
