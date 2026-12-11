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
    for(const [width,height,colorScheme] of [[390,844,'dark'],[1440,900,'light']]){
      const ctx=await browser.newContext({viewport:{width,height},colorScheme,reducedMotion:'reduce',serviceWorkers:'block'});
      await ctx.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
      await ctx.addInitScript(()=>{ if(!localStorage.getItem('ny')) localStorage.setItem('ny','0'); });
      const p=await ctx.newPage(); p.setDefaultTimeout(7500); const errors=[];
      p.on('pageerror',err=>errors.push(err.message));
      await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
      await p.locator('#btnIntranet').click();
      await p.locator('[data-demo="tm"]').click();
      await p.locator('#app').waitFor({state:'visible',timeout:10000});
      // Wait until the mandatory news response is rendered; #app is visible earlier.
      await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
      await p.locator('#siteBoot .sl-screen').waitFor({state:'hidden'});
      if (await p.locator('#newsGate').isVisible()) {
        const unread = p.locator('#newsGate [data-read]:enabled');
        while (await unread.count()) await unread.first().click();
        await p.locator('#ngGo').click();
        await p.locator('#newsGate').waitFor({state:'hidden'});
      }
      await p.evaluate(()=>{ setTab('vmr'); window.scrollTo(0,0); });
      const explanation=p.locator('#anVmr .vmr-explain').first();
      await explanation.locator('summary').click();
      assert.match(await explanation.innerText(),/ММБ: [1-9]\d* из выборки/u);
      assert.match(await explanation.innerText(),/Где чаще не выполнялись критерии/u);
      const note='Отработать два варианта приветствия перед сменой';
      await p.locator('[data-vmr-jump]').click();
      await p.locator('#vmrReview button[data-ri]').first().click();
      const dlg=p.locator('.vm-modal').last();
      const panel=dlg.locator('.vmr-actions');
      await panel.locator('summary').click();
      await panel.locator('textarea').fill(note);
      await panel.getByRole('button',{name:'Назначить действие'}).click();
      await panel.getByText('Действие назначено.').waitFor();
      assert.match(await panel.innerText(),/Повторный замер пока не найден/u);
      assert.ok((await panel.innerText()).includes(note));
      await dlg.getByRole('button',{name:'Закрыть'}).click();
      await p.locator('[data-vmr-tools]').click();
      await p.locator('#vmrHistory').click();
      const list=p.locator('#tasksModal .vmr-actions');
      await list.locator('summary').click();
      await list.locator('.vmr-action-item').waitFor();
      assert.ok((await list.innerText()).includes(note));
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      assert.deepEqual(errors,[]);
      console.log(`PASS ${width}×${height} ${colorScheme}: open metric explanation, assign from real weak-check screen, then find action under Tasks`);
      await ctx.close();
    }
  } finally { await browser?.close(); await new Promise(resolve=>server.close(resolve)); }
})().catch(err=>{console.error(err);process.exitCode=1;});
