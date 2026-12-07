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
    for(const [width,role,colorScheme] of [[320,'manager','dark'],[390,'tm','dark'],[390,'manager','light'],[1440,'tm','light'],[1440,'tm','dark']]){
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
      if(width<600)await p.locator('#mnav [data-mt="dayres"]').click();
      else await p.locator('#tabseg [data-tab="dayres"]').click();
      const pane=p.locator('#m-dayres');
      await pane.getByRole('heading',{name:'Итоги дня',exact:true}).waitFor();
      assert.equal(await p.locator('#mgrHead').isVisible(),false);
      assert.equal(await pane.locator('.dy-k').count(),4);
      assert.equal(await pane.locator('[data-dtop=plan]').count(),role==='tm'?1:0,'role-gated plan unchanged');
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),true);
      assert.ok(await pane.locator('.dy-kpis').evaluate(e=>e.getBoundingClientRect().bottom+60<innerHeight),'first metrics fit');
      const labels=await pane.locator('#dySalon option').allTextContents();
      assert.ok(labels.length>1);
      const snapshot=await p.evaluate(()=>{
        const sal=DATA.salons,d=DAYSEL,rows=sal.map(s=>s.dirs.find(x=>x.key==='phones')).filter(Boolean);
        return {value:rows.reduce((t,x)=>t+(x.days.find(w=>w.d===d)?.v||0),0), date:d};
      });
      const mainNum=await pane.locator('.dy-k').nth(1).locator('b').textContent();
      assert.equal(Number(mainNum.replace(/[^\d.-]/g,'')),snapshot.value);
      if(process.env.DAY_SCREENSHOTS){
        await p.evaluate(()=>scrollTo(0,0)); await p.waitForTimeout(120);
        await p.screenshot({path:path.join(process.env.DAY_SCREENSHOTS,`day-${width}-${role}-${colorScheme}.png`)});
      }
      const focus=pane.locator('[data-dy-under]');
      if(await focus.count()){
        await focus.click();
        const tones=await pane.locator('.dy-desktop tbody .dy-grade').evaluateAll(es=>es.map(x=>x.dataset.grade));
        assert.ok(tones.length>0&&tones.every(x=>['critical','watch'].includes(x)));
        await pane.getByRole('button',{name:'Показать все'}).click();
      }
      if(width<621){
        await pane.locator('.dy-row > summary').first().click();
        assert.equal(await pane.locator('.dy-row[open]').count(),1);
      }else{
        await pane.getByRole('button',{name:'Все направления'}).first().click();
        await pane.locator('#dyDetail[open] .dy-detail-line').first().waitFor();
        await pane.locator('#dyDetail button').click();
      }
      await pane.getByLabel('Направление',{exact:true}).selectOption('sim');
      assert.match(await pane.locator('.dy-kips, .dy-kpis').innerText(),/шт\./);
      const shopOpt=(await pane.locator('#dySalon option').nth(1).getAttribute('value'));
      await pane.getByRole('combobox',{name:'Салон',exact:true}).selectOption(shopOpt);
      assert.equal(await pane.locator('.dy-desktop tbody tr').count(),1);
      await pane.getByLabel('Период',{exact:true}).selectOption('month');
      assert.equal(await pane.locator('.dy-desktop tbody tr').count(),1,'month does not broaden selected scope');
      if(role==='tm'){
        await pane.getByRole('button',{name:'План на день'}).click();
        assert.equal(await pane.locator('#dyDate option[value=month]').count(),0);
        assert.equal(await pane.locator('.dy-k').count(),3);
        assert.match(await pane.locator('.dy-main-k').innerText(),/План на выбранный день/);
        if(process.env.DAY_SCREENSHOTS&&width===390){
          await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:path.join(process.env.DAY_SCREENSHOTS,'day-plan-390.png')});
        }
      }
      await pane.getByRole('button',{name:'Экспорт'}).click();
      const exp=pane.getByRole('dialog',{name:'Экспорт'});
      const download=p.waitForEvent('download');
      await exp.getByRole('button',{name:'Скачать Excel'}).click();
      const f=await download;
      assert.match(f.suggestedFilename(),/\.xls[x]?$/);
      assert.match(await fs.readFile(await f.path(),'utf8'),/<table|Салон/);
      assert.deepEqual(errors,[]);
      console.log('PASS '+role+' at '+width+'px '+colorScheme+' — actual sales, drill-down, filters, plan permission, export');
      await ctx.close();
    }
  } finally { if(browser) await browser.close(); await new Promise(resolve=>server.close(resolve)); }
})().catch(err=>{console.error(err);process.exitCode=1;});
