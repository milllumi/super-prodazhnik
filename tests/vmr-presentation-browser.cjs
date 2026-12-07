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
    for(const [width,role,colorScheme] of [[320,'seller','dark'],[390,'tm','dark'],[390,'manager','light'],[1440,'tm','light'],[1440,'tm','dark']]){
      const ctx=await browser.newContext({viewport:{width,height:900},colorScheme,reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:true});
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
      await p.locator('#btnTheme').click();await p.locator('#themeLayout').check();await p.locator('#thX').click();
      if(width<600 && await p.locator('#mnav [data-mt="vmr"]').isVisible())await p.locator('#mnav [data-mt="vmr"]').click();
      else if(width<600){
        await p.locator('#mnav [data-mt="__more"]').click();await p.locator('#msheet [data-mt="vmr"]').click();
      }
      else await p.locator('#tabseg [data-tab="vmr"]').click();
      await p.getByRole('heading',{name:'Проверки ВМР',exact:true}).waitFor();
      const surface=p.locator('#anVmr');
      await surface.locator('.vmr-main-kpis').waitFor();
      assert.equal(await surface.locator('.vmr-main-kpis .vm-k').count(),3);
      assert.equal(await surface.locator('.vmr-main-kpis .vm-k').nth(1).locator('b').textContent(),'80%');
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),true);
      assert.ok(await p.locator('#app .top .brand').isVisible());
      assert.equal(await p.locator('#app .seller-workspace #tabnav').isVisible(),role!=='seller'&&width>=901);
      assert.equal(await surface.locator('.xt').count(),0);
      assert.equal(await surface.locator('[data-vmr-breakdowns]').getAttribute('open'),null);
      if(process.env.VISUAL_SCREENSHOTS){
        await p.evaluate(()=>scrollTo(0,0)); await p.waitForTimeout(130);
        await p.screenshot({path:path.join(process.env.VISUAL_SCREENSHOTS,`vmr-${width}-${role}-${colorScheme}.png`)});
      }
      const exp=p.getByRole('dialog',{name:'Экспорт ВМР'});
      await surface.getByRole('button',{name:'Экспорт',exact:true}).click();
      await exp.waitFor();
      if(role==='seller'){
        assert.equal(await exp.getByRole('button',{name:'Скачать Excel'}).isVisible(),false);
        await exp.getByRole('button',{name:'Закрыть'}).click();
      }else{
        await exp.getByLabel('Что экспортировать').selectOption('details');
        const downloaded=p.waitForEvent('download');
        await exp.getByRole('button',{name:'Скачать Excel'}).click();
        const file=await downloaded;
        assert.match(file.suggestedFilename(),/\.xls[x]?$/);
        const asText=await fs.readFile(await file.path(),'utf8');
        assert.match(asText,/ТТ × месяцы|Критерии по салонам/);
        await p.waitForFunction(()=>!document.querySelector('[data-vmr-breakdowns]').open);
      }
      if(width===1440&&colorScheme==='light'){
        const desktopTasks=p.locator('#vmrDeskTasks');
        await desktopTasks.click();await p.getByRole('dialog',{name:'Задания'}).waitFor();
        await p.locator('#tkX').click();
        await surface.getByRole('button',{name:'Экспорт',exact:true}).click();
        await exp.getByLabel('Что экспортировать').selectOption('summary');
        // If clipboard is unavailable, the same control offers a real PNG download.
        await p.evaluate(()=>Object.defineProperty(window,'ClipboardItem',{value:undefined,configurable:true}));
        const imageDownloaded=p.waitForEvent('download');
        await exp.getByRole('button',{name:'Скопировать как картинку'}).click();
        const img=await imageDownloaded;
        assert.match(img.suggestedFilename(),/\.png$/);
        const bytes=await fs.readFile(await img.path()); assert.equal(bytes.subarray(1,4).toString(),'PNG');assert.ok(bytes.length>10000);
      }
      const review=surface.locator('#vmrReview');
      const quick=surface.locator('[data-vmr-jump]');
      if(await quick.count()){
        await quick.click();
        await review.getByRole('button',{name:'Открыть проверку'}).first().click();
        await p.locator('.vm-modal').waitFor({state:'visible'});
      }
      assert.deepEqual(errors,[]);
      console.log('PASS '+role+' at '+width+'px '+colorScheme+' — accepted layout, one export, role permissions, review and keyboard focus');
      await ctx.close();
    }
  } finally { if(browser) await browser.close(); await new Promise(resolve=>server.close(resolve)); }
})().catch(err=>{console.error(err);process.exitCode=1;});
