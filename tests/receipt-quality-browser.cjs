const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const mime = {'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'};
(async()=>{
  const server = http.createServer(async (req,res)=>{
    const pathname = new URL(req.url,'http://127.0.0.1').pathname;
    const target = pathname === '/' ? '/index.html' : pathname;
    try {
      const file = path.join(root,target);
      res.setHeader('content-type',mime[path.extname(file)] || 'application/octet-stream');
      res.end(await fs.readFile(file));
    } catch {res.statusCode=404;res.end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  let browser;
  try {
    browser=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {}), args:['--no-sandbox']});
    for(const [width,role,colorScheme] of [[320,'tm','dark'],[1440,'tm','light'],[390,'manager','light'],[390,'seller','dark']]){
      const ctx=await browser.newContext({viewport:{width,height:900},colorScheme,reducedMotion:'reduce',serviceWorkers:'block'});
      await ctx.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
      await ctx.addInitScript(()=>localStorage.setItem('ny','0'));
      const p=await ctx.newPage(); p.setDefaultTimeout(7500); const errors=[];
      p.on('pageerror',err=>errors.push(err.message));
      await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
      await p.locator('#btnIntranet').click();
      await p.locator('[data-demo="'+role+'"]').click();
      await p.locator('#app').waitFor({state:'visible'});
      await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
      await p.waitForTimeout(100);
      if(await p.locator('#newsGate').isVisible()){
        const unread=p.locator('#newsGate [data-read]:enabled');
        while(await unread.count())await unread.first().click();
        await p.locator('#ngGo').click();
        await p.locator('#newsGate').waitFor({state:'hidden'});
      }
      const nav=p.locator('#tabseg [data-tab="receiptquality"]');
      const panel=p.locator('#m-receiptquality');
      if(role==='tm'){
        await nav.waitFor({state:'attached'});
        if(width<600){
          await p.locator('#mnav [data-mt="__more"]').click();
          const control=p.locator('#msheet section').filter({hasText:'Контроль'});
          await control.getByRole('button',{name:'Журнал расхождений'}).click();
        }else{
          if(await nav.isVisible())await nav.click();
          else await p.evaluate(()=>document.querySelector('#tabseg [data-tab="receiptquality"]').click());
        }
        await panel.getByRole('heading',{name:'Журнал расхождений'}).waitFor();
        await panel.getByText('Выгрузка не завершена',{exact:true}).waitFor();
        assert.match(await panel.innerText(),/83 из 100/);
        assert.equal(await panel.locator('.rq-record').count(),4);
        await panel.getByText('Последние попытки выгрузки').click();
        assert.match(await panel.locator('.rq-history').innerText(),/Выгрузка отклонена/);
        await panel.getByLabel('Причина').selectOption('shop_unbound');
        await panel.locator('.rq-record').first().waitFor();
        await p.waitForFunction(()=>document.querySelectorAll('#m-receiptquality .rq-record').length===1);
        assert.match(await panel.locator('.rq-record').first().innerText(),/ДЕМО-3104/);
        assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),true);
        if(process.env.QUALITY_SCREENSHOT&&width===320){
          await panel.getByLabel('Причина').selectOption('all');
          await p.waitForFunction(()=>document.querySelectorAll('#m-receiptquality .rq-record').length===4);
          await p.screenshot({path:process.env.QUALITY_SCREENSHOT});
        }
        await p.evaluate(()=>setTab('vmr'));
        assert.equal(await panel.locator('.rq-record').count(),0);
      }else{
        assert.equal(await nav.count(),0);
        const direct=await p.evaluate(()=>api({action:'receipt_quality',token:store.get('token')}));
        assert.equal(direct.error,'forbidden');
        await p.evaluate(()=>setTab('receiptquality'));
        assert.equal(await panel.locator('.rq-record').count(),0);
      }
      assert.deepEqual(errors,[]);
      console.log('PASS '+role+' at '+width+'px — route permissions, incomplete import, reason filter, responsive display, leave and clear');
      await ctx.close();
    }
  } finally { if(browser) await browser.close(); await new Promise(resolve=>server.close(resolve)); }
})().catch(err=>{console.error(err);process.exitCode=1;});
