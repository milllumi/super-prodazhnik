const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, process.argv[2]||'..');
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
    for(const width of [1440,390]){
      const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:true});
      await ctx.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
      await ctx.addInitScript(()=>localStorage.setItem('ny','0'));
      const p=await ctx.newPage();p.setDefaultTimeout(7500);const errors=[];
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
      await p.evaluate(()=>{
        localStorage.setItem('tmb.v2.'+DATA.name.toLowerCase(),JSON.stringify({ov:{'op.bln.act':'99','op.mnp':'95'}}));
        window.tmbOperatorFixture='yes';
        const original=api;
        api=async q=>{
          const response=await original(q);
          if(q.action!=='tm_sheets')return response;
          if(q.rawForecasts!==true)throw Error('Missing raw forecast request');
          const main=response.tables[0], h=main.findIndex(r=>r[0]==='ТМ' && r[7]==='Наименование ТТ');
          const stores=main.slice(h+1).filter(r=>r[3]==='БЛН'&&r[4]);
          const labels=['','','','','','Gross AS 1-15','','','Выручка 1М','','','МНП','',''];
          const header=['ТМ','Регион','Оператор','Код ТТ','Название ТТ','План','Факт','% прогноз','План','Факт','% прогноз','План','Факт','% прогноз'];
          const row=(s,a,v,m)=>[s[0],s[5],s[3],s[4],s[7],'100','90',a,'100','90',v,'100','90',m];
          const rdo=[labels,header,row(stores[0],1,1.01,1),row(stores[1],0.999999,.8,.99)];
          const fallback=[['Название ТТ','СИМ, Итого','Активные 15 дней','МНП'],[stores.at(-1)[7],'104%','999%','999%']];
          return {...response,tables:tmbOperatorFixture==='yes'?[main,fallback,rdo]:[main,fallback]};
        };
      });
      if(width<=900){
        await p.locator('#mnav [data-mt="__more"]').click();await p.locator('#msheet [data-mt="tmbonus"]').click();
      }else await p.locator('#tabseg [data-tab="tmbonus"]').click();
      await p.waitForFunction(()=>document.querySelector('#tmStat .dot')?.classList.contains('ok'));
      const pane=p.locator('#tmb');
      await pane.locator('[data-act=opToggle]').click();
      const act=pane.locator('[data-k="op.bln.act"]'), mnp=pane.locator('[data-k="op.mnp"]');
      const coverage=await act.locator('xpath=ancestor::div[contains(@class,"row")][1]').innerText();
      assert.match(coverage,/1 из 6 ТТ.*без прогноза: 1/s);
      assert.equal(await act.inputValue(),'16,7');
      assert.equal(await mnp.inputValue(),'16,7');
      assert.equal(await act.getAttribute('readonly'),'');
      assert.equal(await mnp.getAttribute('readonly'),'');
      const next=p.waitForEvent('download');await pane.locator('#tmXls').click();
      const f=await next, bytes=await fs.readFile(await f.path());
      assert.match(f.suggestedFilename(),/\.xlsx$/);
      assert.match(bytes.toString('utf8'),/Операторские РДО ММБ|ОПЕРАТОРСКИЕ РДО ММБ/);
      assert.match(bytes.toString('utf8'),/1\/6 ТТ/);
      await p.evaluate(()=>{window.tmbOperatorFixture='missing';});await pane.locator('#tmRef').click();
      await pane.getByText('лист «Операторские РДО ММБ» не найден. Показатели операторского блока недоступны.',{exact:false}).waitFor();
      assert.equal(await act.inputValue(),'','obsolete data cannot reappear when sheet is absent');
      assert.equal(await mnp.inputValue(),'','no legacy sheet fallback in operator bonus');
      assert.deepEqual(errors,[]);
      console.log(`PASS ${width}px — operator values, counts, source isolation, real XLSX, stale clearing`);
      await ctx.close();
    }
  }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(err=>{console.error(err);process.exitCode=1;});
