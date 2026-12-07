const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, process.env.REVIEW_CANDIDATE||'..');
const mime = {'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'};
(async()=>{
  const server = http.createServer(async (req,res)=>{
    const pathname = new URL(req.url,'http://127.0.0.1').pathname;
    const target = pathname === '/' ? '/index.html' : pathname;
    try {
      const file = path.join(root,target);
      res.setHeader('content-type',mime[path.extname(file)] || 'application/octet-stream');
      const bytes=await fs.readFile(file);
      // The production menu intentionally hides Bonus TM in DEMO; exercise its real navigation only in this test shell.
      res.end(target==='/index.html'?bytes.toString().replace("t[i][0]==='tmbonus'||t[i][0]==='links'","t[i][0]==='links'"):bytes);
    } catch {res.statusCode=404;res.end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  let browser;
  try {
    browser=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {}), args:['--no-sandbox']});
    for(const [width,fixture] of [[1440,true],[390,true],[320,false]]){
      const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:true});
      await ctx.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
      await ctx.addInitScript(()=>localStorage.setItem('ny','0'));
      const p=await ctx.newPage();p.setDefaultTimeout(7500);const errors=[];
      await p.clock.setFixedTime(new Date('2026-12-07T12:00:00Z'));
      p.on('pageerror',e=>errors.push(e.message));
      await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
      await p.locator('#btnIntranet').click();await p.locator('[data-demo="tm"]').click();
      await p.locator('#app').waitFor();
      await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
      if(await p.locator('#newsGate').isVisible()){
        const unread=p.locator('#newsGate [data-read]:enabled');
        while(await unread.count())await unread.first().click();
        await p.locator('#ngGo').click();
      }
      if(fixture){
        await p.evaluate(()=>{
          localStorage.setItem('tmb.v2.'+DATA.name.toLowerCase(),JSON.stringify({ov:{'adm.vmr':'99', 'adm.photo':'80'}}));
          window.__fixture='base';window.__manualReads=0;
          const original=api;
          api=function(q){
            if(q.action==='tm_report'&&q.name==='vmr'){
              if(__fixture==='partial')return Promise.resolve({error:'network'});
              const grid=[['ТМ','ТТ','Дата','Оценка']];
              grid.push(['ТМ','КЗН Зорге 75 БЛН','09.11.2026',__fixture==='zero'?'21%':'60%']);
              if(__fixture==='base'||__fixture==='later')grid.push(
                ['ТМ','КЗН Мира 30а БЛН','09.11.2026','78%'],
                ['ТМ','КЗН Ямашева 71а БЛН','10.11.2026','93%'],
                ['ТМ','Арск Свободы 29 Т2','19.11.2026',__fixture==='later'?'99%':'75%'],
                ['ТМ','Кукмор Ленина 30Б МТС','19.10.2026','99%']);
              return Promise.resolve({grid,truncated:__fixture==='truncated'});
            }
            if(q.action==='vmr_manual_get'&&q.statsOnly===true){
              window.__manualReads++;
              return Promise.resolve({tm:true,items:[{id:'m1',tt:'Зорге 75',date:'10.11.2026',score:100}]});
            }
            return original(q);
          };
        });
      }
      if(width<=900){
        await p.locator('#mnav [data-mt="__more"]').click();await p.locator('#msheet [data-mt="tmbonus"]').click();
      }else await p.locator('#tabseg [data-tab="tmbonus"]').click();
      await p.waitForFunction(()=>document.querySelector('#tmStat .dot')?.classList.contains('ok'));
      const pane=p.locator('#tmb');
      await pane.locator('[data-act=admToggle]').click();
      const ratio=pane.locator('[data-tmb-vmr]');
      const row=ratio.locator('xpath=../..');
      await ratio.waitFor();
      assert.equal(await pane.locator('[data-k="adm.vmr"]').count(),0);
      if(fixture){
        assert.equal(await ratio.textContent(),'16,7%');
        assert.equal(await p.evaluate(()=>window.__manualReads),0);
        assert.match(await row.innerText(),/1 из 6 точек с ВМР ≥80%.*4 из 6.*только официальные/s);
        assert.equal(await pane.locator('[data-k="adm.photo"]').inputValue(),'80','adjacent override left untouched');
        const next=p.waitForEvent('download');await pane.locator('#tmXls').click();
        const d=await next, bytes=await fs.readFile(await d.path());
        assert.match(d.suggestedFilename(),/\.xlsx$/);
        assert.equal(bytes.subarray(0,2).toString(),'PK');
        const workbook=bytes.toString('utf8');
        assert.match(workbook,/ВМР: точек от 80% включительно/);
        assert.match(workbook,/ВМР: только официальные проверки ММБ/);
        assert.match(workbook,/19\.11\.2026/);
        assert.match(workbook,/0\.16666666666666666/);
        const grandRow=Array.from(workbook.matchAll(/<row [^>]*>[\s\S]*?<\/row>/g),m=>m[0]).find(s=>s.includes('Итого к выплате'));
        assert.ok(grandRow,'workbook payout row');
        const payoutCells=Array.from(grandRow.matchAll(/<v>([^<]+)<\/v>/g),m=>Number(m[1]));
        const payout=Number((await pane.locator('#tmTot').textContent()).replace(/[^0-9-]/g,''));
        assert.equal(Math.round(payoutCells.at(-1)),payout,'Excel payout matches the displayed amount');
        assert.match(await pane.locator('[data-coverage-vmr]').innerText(),/Ручные замеры не входят в бонус/);
        await p.evaluate(()=>{window.__fixture='later';});await pane.locator('#tmRef').click();
        await pane.locator('[data-tmb-vmr]').filter({hasText:/^33,3%$/}).waitFor();
        assert.equal(await p.evaluate(()=>window.__manualReads),0);
        await p.evaluate(()=>{window.__fixture='zero';});await pane.locator('#tmRef').click();
        await pane.locator('[data-tmb-vmr]').filter({hasText:/^0%$/}).waitFor();
        assert.match(await row.innerText(),/0 из 6 точек с ВМР ≥80%.*1 из 6/s);
        for(const mode of ['truncated','partial']){
          await p.evaluate(v=>{window.__fixture=v;},mode);await pane.locator('#tmRef').click();
          await p.waitForFunction(()=>!document.querySelector('#tmRef').classList.contains('spin'));
          await row.getByText('Официальный отчёт ВМР не загрузился полностью').waitFor();
          assert.equal(await ratio.textContent(),'—');
        }
      }else{
        assert.match(await row.innerText(),/ВМР пройден.*(?:из 6 точек|Нет официальных проверок ВМР за период)/s);
      }
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),true);
      assert.deepEqual(errors,[]);
      console.log(`PASS ${width}px — entry Бонус ТМ, refresh, automatic VMR, ${fixture?'official only, manual API unused, independent date, XLSX, valid zero and missing':'actual demo data'}`);
      await ctx.close();
    }
  }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(err=>{console.error(err);process.exitCode=1;});
