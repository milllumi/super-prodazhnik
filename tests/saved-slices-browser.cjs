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
    for(const [width,role] of [[390,'seller'],[1440,'tm']]){
      const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block',permissions:['clipboard-read','clipboard-write']});
      await ctx.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
      await ctx.addInitScript(()=>localStorage.setItem('ny','0'));
      const p=await ctx.newPage(); p.setDefaultTimeout(7500); const errors=[];
      p.on('pageerror',err=>errors.push(err.message));
      await p.clock.setFixedTime(new Date('2026-11-18T12:15:00Z'));
      await p.goto(origin+'/#slice=vmr&period=7d&quality=low&src=manual&role=tm',{waitUntil:'domcontentloaded'});
      await p.locator('#btnIntranet').click();
      const names=await p.locator('[data-demo]').evaluateAll(x=>x.map(el=>el.dataset.demo));
      await p.locator('[data-demo="'+(role==='seller'?names[0]:role)+'"]').click();
      await p.locator('#app').waitFor({state:'visible'});
      const continueGate=async()=>{
        for(let i=0;i<80;i++){
          if(await p.locator('#newsGate').isVisible()){
            const unread=p.locator('#newsGate [data-read]:enabled');
            while(await unread.count())await unread.first().click();
            await p.locator('#ngGo').click();
            return;
          }
          if(await p.locator('.vmr-toolbar').isVisible())return;
          await p.waitForTimeout(70);
        }
      };
      await continueGate();
      await p.locator('#btnTheme').click();await p.locator('#themeLayout').check();await p.locator('#thX').click();
      await p.locator('.vmr-toolbar').waitFor();
      assert.equal(await p.evaluate(()=>vmrRole()),role);
      assert.match(await p.locator('.vmr-toolbar-text').innerText(),/Последние 7 дней.*Ручные.*Ниже 80%/s);
      await p.locator('[data-vmr-tools]').click();
      const slice=p.locator('[data-vmr-slices]');
      await slice.locator('summary').click();
      await slice.getByRole('textbox',{name:'Название среза'}).fill('Проверка смены');
      await slice.getByRole('button',{name:'Сохранить текущий'}).click();
      await slice.getByRole('button',{name:'Проверка смены',exact:true}).waitFor();
      await slice.getByRole('button',{name:'Скопировать ссылку'}).click();
      const link=await p.evaluate(()=>navigator.clipboard.readText());
      assert.equal(link,origin+'/#slice=vmr&period=7d&quality=low&src=manual');
      await slice.getByRole('button',{name:'Ручные замеры · 30 дней'}).click();
      assert.match(await p.locator('.vmr-toolbar-text').innerText(),/Последние 30 дней/);
      await slice.getByRole('button',{name:'Проверка смены',exact:true}).click();
      assert.match(await p.locator('.vmr-toolbar-text').innerText(),/Последние 7 дней/);
      await p.evaluate(()=>{location.hash='slice=receipts&period=today&receiptStatus=pending';});
      const tasks=p.getByRole('dialog',{name:role==='seller'?'Чеки без допов':'Задания'});
      await tasks.locator('[data-receipt-slices]').waitFor();
      assert.equal(await tasks.locator('[data-slice-receipt=period]').inputValue(),'today');
      assert.equal(await tasks.locator('[data-slice-receipt=receiptStatus]').inputValue(),'pending');
      for(const row of await tasks.locator('.tk-receipt').all()){
        assert.match(await row.innerText(),/18\.11\.2026.*нужен комментарий/is);
      }
      await tasks.locator('[data-slice-receipt=period]').selectOption('all');
      await tasks.locator('[data-slice-receipt=receiptStatus]').selectOption('all');
      assert.equal(await tasks.locator('[data-at-row]').count(),await p.evaluate(() => Math.min(80,TASK_RECEIPTS.taskChecks.length)));
      assert.deepEqual(errors,[]);
      console.log('PASS '+role+' at '+width+'px — links after login, save and reopen slices, shared URL, receipt filters');
      await ctx.close();
    }
  } finally { if(browser) await browser.close(); await new Promise(resolve=>server.close(resolve)); }
})().catch(err=>{console.error(err);process.exitCode=1;});
