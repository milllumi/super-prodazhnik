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
    const bg={};
    for (const [width,height,colorScheme] of [[1440,900,'light'],[390,844,'dark']]) {
      const ctx=await browser.newContext({viewport:{width,height},colorScheme,reducedMotion:'reduce',serviceWorkers:'block'});
      await ctx.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
      await ctx.addInitScript(()=>{
        if (!sessionStorage.getItem('test-init')){
          localStorage.setItem('prefx','signal');
          localStorage.setItem('theme:тм демо', JSON.stringify({pre:'signal',mode:'light'}));
          localStorage.setItem('ny','0');
          sessionStorage.setItem('test-init','1');
        }
      });
      const p=await ctx.newPage(); p.setDefaultTimeout(7500); const errors=[];
      p.on('pageerror',err=>errors.push(err.message));
      await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
      // The approved entry screen is intentionally independent of the saved workspace theme.
      assert.equal(await p.locator('html').getAttribute('data-entry'),'');
      for(const attr of ['data-pre','data-theme','data-design','data-ios']) assert.equal(await p.locator('html').getAttribute(attr),null,attr+' must not leak into login');
      assert.equal(await p.locator('#themeCss').count(),0,'no saved palette on entry');
      assert.ok(await p.locator('link[data-renewed-style]').evaluateAll(els=>els.length>0&&els.every(e=>e.media==='not all')),'renewed styles stay disabled on entry');
      await p.locator('#btnIntranet').click();
      await p.locator('[data-demo="seller"]').click();
      await p.locator('#app').waitFor({state:'visible',timeout:10000});
      await p.waitForFunction(()=>!document.documentElement.hasAttribute('data-entry')&&document.documentElement.dataset.pre==='classic');
      assert.equal(await p.locator('html').getAttribute('data-pre'),'classic','legacy preset falls back to Classic in the workspace');
      bg[colorScheme]=await p.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--bg').trim());
      if (await p.locator('#newsGate').isVisible()) {
        const unread = p.locator('#newsGate [data-read]:enabled');
        while (await unread.count()) await unread.first().click();
        await p.locator('#ngGo').click();
        await p.locator('#newsGate').waitFor({state:'hidden'});
      }
      await p.locator('#btnTheme').click();await p.locator('#themeLayout').check();await p.locator('#thX').click();
      assert.equal(await p.locator('#btnTasks').isVisible(),false);
      if(width<900){await p.locator('#mnav [data-mt="__more"]').click();await p.locator('#msheet [data-mt=vmr]').click();}
      else await p.locator('#attachSellerNav [data-attach-nav=vmr]').click();
      await p.locator('#vmrHistory').click();
      await p.getByRole('dialog',{name:'История ручных замеров'}).waitFor();
      await p.locator('#tkBody [data-vmr-scope="received"]').waitFor();
      const scope=p.locator('#tkBody [data-vmr-history]');
      assert.equal(await scope.locator('[data-mvm]').count(),2);
      assert.equal(await scope.locator('[data-vmr-filter="employee"]').count(),0);
      assert.equal(await p.locator('#tkDoVmr').count(),0);
      await scope.locator('.tk-vmr-filter>summary').click();
      await scope.locator('[data-vmr-filter="scenario"]').selectOption('Продажа');
      assert.equal(await scope.locator('[data-mvm]').count(),1);
      await scope.locator('[data-mvm]').click();
      await p.locator('.vm-modal').getByText('Демонстрационная проверка сотрудника.').waitFor();
      await p.keyboard.press('Escape');
      assert.equal(await scope.locator('[data-mvm]').count(),1);
      await scope.locator('[data-vmr-filter="score"]').selectOption('ok');
      await scope.getByText('По этим фильтрам замеров нет.').waitFor();
      await scope.locator('[data-vmr-reset]').click();
      assert.equal(await scope.locator('[data-mvm]').count(),2);
      await p.locator('#tkX').click();
      await p.evaluate(()=>setTab('vmr'));
      await p.locator('[data-vmr-tools]').click();
      await p.locator('#vmrSource').getByText(/Ручные замеры: 2/).waitFor();
      await p.locator('#anVmr [data-vmr-filters]').click();
      await p.locator('#vmrFilters select[name="src"]').selectOption('manual');
      await p.locator('#vmrFilters button[type="submit"]').click();
      assert.equal(await p.locator('#anVmr .rv-box [data-ri]').count(),2);
      assert.match(await p.locator('#anVmr .rv-box').innerText(),/Ручной замер/);
      assert.doesNotMatch(await p.locator('#anVmr .rv-box').innerText(),/Отчёт ММБ/);
      assert.deepEqual(errors,[]);
      console.log('PASS '+width+'×'+height+' — evaluated employee, own history filter, reopen and reset');
      await ctx.close();
    }
    assert.notEqual(bg.light,bg.dark);
  } finally { if(browser) await browser.close(); await new Promise(resolve=>server.close(resolve)); }
})().catch(err=>{console.error(err);process.exitCode=1;});
