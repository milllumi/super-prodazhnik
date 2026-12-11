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
      await p.locator('[data-demo="tm"]').click();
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
      const tasksEntry=p.locator(width<=900?'#mnav [data-mt="__tasks"]':'#btnTasks');
      await tasksEntry.click();
      const tasks=p.locator('#tasksModal'), body=tasks.locator('#tkBody');
      await tasks.locator('[data-tk="news"]').click();
      await body.locator('[data-tkd="approve"]').first().waitFor({state:'visible'});
      await body.locator('[data-tkd="approve"]').first().click();
      await body.getByText('Новостей на модерации нет.',{exact:false}).waitFor();
      await tasks.locator('[data-tk="att"]').click();
      await body.locator('[data-atc]').first().waitFor({state:'visible'});
      const noExtras=body.locator('[data-atc]').filter({hasText:'Оставить комментарий'}).first();
      const receipt=await noExtras.getAttribute('data-atc');
      await noExtras.click();
      await p.locator('#atqT').fill('Тестовый комментарий на демо-чеке');
      await p.locator('#atqSend').click();
      await p.locator('#atqOk').waitFor();
      await p.locator('#atqOk').click();
      await p.locator('#atq').getByText('Подтверждён ТМ',{exact:false}).waitFor();
      await p.locator('#atqX').click();
      await body.locator('[data-atc="'+receipt+'"]').locator('xpath=../..').getByText('подтверждён',{exact:false}).waitFor();
      await tasks.locator('[data-tk="rev"]').click();
      await body.locator('[data-ri]').first().waitFor({state:'visible'});
      await tasks.locator('[data-tk="vmr"]').click();
      for(const person of ['Тестов Первый','Тестова Вторая']){
        if (!(await tasks.isVisible())) await tasksEntry.click();
        await body.locator('#tkDoVmr').click();
        assert.equal(await p.locator('#mvmFio').inputValue(),'');
        assert.equal(await p.locator('#mvmCm').inputValue(),'');
        await p.locator('#mvmFio').fill(person);
        await p.locator('#mvmCm').fill('Проверка сохранения в демо');
        await p.locator('[data-mv="1"][data-v="1"]').click();
        if (person==='Тестов Первый') {
          await p.locator('#mvmCm').evaluate(el=>{
            const canvas=document.createElement('canvas');canvas.width=2;canvas.height=2;
            canvas.getContext('2d').fillRect(0,0,2,2);
            return new Promise(resolve=>canvas.toBlob(blob=>{
              const data=new DataTransfer();data.items.add(new File([blob],'test.png',{type:'image/png'}));
              el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data}));resolve();
            }));
          });
          await p.locator('#mvmImg').waitFor({state:'visible'});
        }
        await p.locator('#mvmSave').click();
        await p.locator('#mvmFio').waitFor({state:'hidden'});
      }
      const manual=await p.evaluate(()=>demoApi({action:'vmr_manual_get'}));
      assert.equal(manual.items.filter(x=>x.fio.startsWith('Тестов')).length,2);
      assert.match(manual.items.find(x=>x.fio==='Тестов Первый').img,/^data:image\/jpeg;base64,/);
      await p.evaluate(()=>setTab('vmr'));
      await p.locator('#anVmr [data-vmr-filters]').click();
      await p.locator('#vmrFilters select[name="m"]').selectOption('2026-11');
      await p.locator('#vmrFilters button[type="submit"]').click();
      assert.equal(await p.locator('#anVmr .vm-chart svg').first().locator('circle').count(),1);
      console.log('PASS '+width+'×'+height+' — moderation, receipts, reports, separate VMR form and image');
      await p.locator('#btnTheme').click();
      const panel=p.locator('#themePanel');
      await panel.waitFor({state:'visible'});
      assert.deepEqual(await panel.locator('[data-pre]').evaluateAll(el=>el.map(e=>e.dataset.pre)),['classic','pixel','style','comic']);
      for(const preset of ['pixel','style','comic','classic']){
        await panel.locator('[data-pre="'+preset+'"]').click();
        assert.equal(await p.locator('html').getAttribute('data-pre'),preset);
      }
      await panel.locator('[data-pre="pixel"]').click();
      await p.reload({waitUntil:'domcontentloaded'});
      await p.waitForFunction(()=>document.documentElement.dataset.pre==='pixel');
      assert.equal(await p.locator('html').getAttribute('data-ios'),'px');
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1));
      assert.deepEqual(errors,[]);
      console.log('PASS '+width+'×'+height+' '+colorScheme+' — demo, theme fallback, switch, reload');
      await ctx.close();
    }
    assert.notEqual(bg.light,bg.dark);
  } finally { if(browser) await browser.close(); await new Promise(resolve=>server.close(resolve)); }
})().catch(err=>{console.error(err);process.exitCode=1;});
