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
    for(const [width,height,colorScheme] of [[390,844,'light'],[390,844,'dark'],[1440,900,'light'],[1440,900,'dark']]){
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
      await p.locator('#btnTheme').click();await p.locator('#themeLayout').check();await p.locator('#thX').click();
      await p.evaluate(()=>{ setTab('vmr'); window.scrollTo(0,0); });
      const bar=p.locator('#anVmr .vmr-toolbar'), button=bar.locator('[data-vmr-filters]'), dialog=p.locator('#vmrFilters');
      await bar.waitFor();
      assert.equal(await bar.count(),1);
      const aboveFold=await p.locator('.vmr-main-kpis .vm-k b').first().boundingBox();
      assert.ok(aboveFold && aboveFold.y>=0 && aboveFold.y+aboveFold.height<height, JSON.stringify(aboveFold));
      assert.equal(await bar.locator('.vmr-toolbar-text b').textContent(),'Весь период');
      await button.click();
      await dialog.locator('select[name="y"]').selectOption('2026');
      await dialog.locator('select[name="m"]').selectOption('2026-11');
      await dialog.locator('select[name="src"]').selectOption('official');
      await dialog.locator('button[type="submit"]').click();
      await dialog.waitFor({state:'hidden'});
      assert.match(await bar.innerText(),/ноя 2026.*ММБ/s);
      assert.equal(await p.locator('#anVmr .vm-chart svg').first().locator('circle').count(),1);
      await button.click();
      await dialog.locator('[data-vmr-reset]').click();
      assert.equal(await dialog.locator('select[name="src"]').inputValue(),'all');
      await dialog.locator('button[type="submit"]').click();
      await dialog.waitFor({state:'hidden'});
      await p.locator('[data-vmr-breakdowns] > summary').click();
      const crit=p.getByRole('heading',{name:'Критерии по салонам'}).locator('..');
      if(width<640){
        assert.equal(await crit.locator('.vmr-desktop.vmr-matrix').isVisible(),false);
        const first=crit.locator('.vmr-mini-row').first();
        await first.locator('summary').click();
        assert.equal(await first.getAttribute('open'),'');
        assert.ok(await first.locator('li').count()>0);
        const noScroll=await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1);
        assert.equal(noScroll,true);
      }else{
        assert.equal(await crit.locator('.vmr-mini').isVisible(),false);
        const info=await crit.locator('.vmr-matrix').evaluate(el=>{
          const g=s=>getComputedStyle(el.querySelector(s)), wrap=getComputedStyle(el);
          return {head:g('thead').position,first:g('tbody th.l').position, bg:g('thead th').backgroundColor,overflow:wrap.overflowX};
        });
        assert.equal(info.head,'sticky'); assert.equal(info.first,'sticky');
        assert.ok(info.bg && info.bg!=='rgba(0, 0, 0, 0)');
        assert.equal(info.overflow,'auto');
      }
      await crit.scrollIntoViewIfNeeded();
      const bounds=await bar.boundingBox();
      assert.ok(bounds && bounds.y>=0 && bounds.y<130, JSON.stringify(bounds));
      await p.locator('[data-vmr-jump]').click();
      const rows=p.locator('#vmrReview [data-ri]');
      await rows.first().click();
      await p.locator('.vm-modal').waitFor({state:'visible'});
      assert.deepEqual(errors,[]);
      console.log('PASS '+width+'×'+height+' '+colorScheme+' — sticky single filters, period/score above fold, responsive criteria, open weak assessment');
      await ctx.close();
    }
  } finally { if(browser) await browser.close(); await new Promise(resolve=>server.close(resolve)); }
})().catch(err=>{console.error(err);process.exitCode=1;});
