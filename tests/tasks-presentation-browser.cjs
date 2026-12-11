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
    for(const [width,role,colorScheme] of [[320,'seller','dark'],[390,'manager','light'],[390,'manager','dark'],[1440,'manager','light'],[1440,'manager','dark'],[1440,'tm','dark']]){
      const ctx=await browser.newContext({viewport:{width,height:900},colorScheme,reducedMotion:'reduce',serviceWorkers:'block'});
      await ctx.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
      await ctx.addInitScript(()=>localStorage.setItem('ny','0'));
      const p=await ctx.newPage(); p.setDefaultTimeout(7500); const errors=[];
      p.on('pageerror',err=>errors.push(err.message));
      await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
      await p.locator('#btnIntranet').click();
      const names=await p.locator('[data-demo]').evaluateAll(x=>x.map(el=>el.dataset.demo));
      await p.locator('[data-demo="'+(role==='seller'?names[0]:role)+'"]').click();
      await p.locator('#app').waitFor();
      await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
      if(await p.locator('#newsGate').isVisible()){
        const unread=p.locator('#newsGate [data-read]:enabled');
        while(await unread.count())await unread.first().click();
        await p.locator('#ngGo').click();
      }
      await p.locator('#btnTheme').click();await p.locator('#themeLayout').check();await p.locator('#thX').click();
      if(role==='seller'){
        assert.equal(await p.locator('#btnTasks').isVisible(),false);
        await p.locator('#mnav [data-mt=__more]').click();
        await p.locator('#msheet [data-mt=attach]').click();
      }
      const entry=p.locator(role==='seller'?'[data-seller-receipts]':width<=900?'#mnav [data-mt="__tasks"]':'#btnTasks');
      await entry.click();
      const dialog=p.getByRole('dialog',{name:role==='seller'?'Чеки без допов':'Задания',exact:true});
      await dialog.getByRole('heading',{name:'Только телефон в чеке'}).waitFor();
      if(role==='seller')assert.equal(await dialog.locator('[data-tk]').count(),0);
      else assert.equal(await dialog.getByRole('button',{name:'Чеки',exact:true}).getAttribute('aria-pressed'),'true');
      assert.equal(await dialog.getByRole('button',{name:'Модерация',exact:true}).count(),role==='tm'?1:0);
      if(role!=='seller')assert.equal(await dialog.locator('[data-tk-count=att]').textContent(),await p.evaluate(()=>fmt(tasksCounts().att)));
      assert.equal(await p.locator('#app').evaluate(el=>!!el.closest('[inert]')),true);
      assert.equal(await p.locator('#tkX').evaluate(el=>el===document.activeElement),true);
      assert.equal(await dialog.locator('.tk-mc').evaluate(el=>getComputedStyle(el).backgroundColor.startsWith('rgb(')&&el.scrollWidth<=el.clientWidth+1),true);
      const overflow=await dialog.locator('#tkBody').evaluate(el=>el.scrollWidth-el.clientWidth);
      assert.ok(overflow<=1,'horizontal overflow: '+overflow);
      if(process.env.TASK_SCREENSHOTS&&width!==320){
        const snap=label=>p.screenshot({path:path.join(process.env.TASK_SCREENSHOTS,`tasks-${label}-${width}-${role}-${colorScheme}.png`)});
        await snap('receipts');
        if(role==='manager'&&width===390){
          await dialog.getByRole('button',{name:'Замеры ВМР',exact:true}).click();
          await dialog.locator('[data-vmr-history] summary').waitFor();
          await snap('vmr');
          await dialog.getByRole('button',{name:'На разбор',exact:true}).click();
          await dialog.getByText('Ниже 80%',{exact:false}).waitFor();
          await snap('review');
          await dialog.getByRole('button',{name:'Чеки',exact:true}).click();
          await dialog.getByRole('heading',{name:'Только телефон в чеке'}).waitFor();
        }
      }
      const receipt=dialog.locator('[data-at-row]').first();
      if (role==='seller' && !(await receipt.count())) {
        await p.keyboard.press('Escape');
        assert.equal(await dialog.count(),0);
        assert.equal(await entry.evaluate(el=>el===document.activeElement),true);
        assert.deepEqual(errors,[]);
        console.log('PASS seller 320px dark: section entry, role, count, layout and focus');
        await ctx.close(); continue;
      }
      // aria-labelledby takes precedence over the historical generic aria-label.
      const phone=await receipt.evaluate(el=>el.closest('.tk-receipt').querySelector('.tk-receipt-info b').textContent.trim());
      assert.ok(phone);
      await receipt.click();
      const detail=p.getByRole('dialog',{name:phone,exact:true});
      await detail.waitFor();
      assert.equal(await detail.getAttribute('id'),'atq');
      assert.equal(await detail.getAttribute('aria-labelledby'),'rdReceiptTitle');
      assert.equal(await detail.getByRole('heading',{name:phone,exact:true}).getAttribute('id'),'rdReceiptTitle');
      assert.equal(await p.locator('#tasksModal').evaluate(el=>!!el.closest('[inert]')),true);
      const close=detail.getByRole('button',{name:'Закрыть'});
      if(await detail.locator('#atqT').count()){
        const picker=detail.locator('.receipt-reason-picker'), trigger=picker.locator('summary');
        assert.equal(await trigger.evaluate(el=>el===document.activeElement),true);
        await trigger.press('Space');
        await picker.locator('button').first().waitFor();
        assert.deepEqual(await picker.locator('button').allTextContents(),['Не знал про акцию','Забыл про акцию','Клиент отказался']);
        await p.keyboard.press('End');
        assert.equal(await picker.locator('button').last().evaluate(el=>el===document.activeElement),true);
        await p.keyboard.press('Escape');
        assert.equal(await picker.evaluate(el=>el.open),false);
        assert.equal(await detail.isVisible(),true);
        assert.equal(await trigger.evaluate(el=>el===document.activeElement),true);
      }
      if(await detail.locator('#atqSend').count()){
        await p.keyboard.press('Shift+Tab');
        assert.equal(await close.evaluate(el=>el===document.activeElement),true);
        await p.keyboard.press('Shift+Tab');
        assert.equal(await detail.locator('#atqSend').evaluate(el=>el===document.activeElement),true);
        await p.keyboard.press('Tab');
        assert.equal(await close.evaluate(el=>el===document.activeElement),true);
      }
      await p.keyboard.press('Escape');
      assert.equal(await detail.count(),0);
      assert.equal(await receipt.evaluate(el=>el===document.activeElement),true);
      await p.keyboard.press('Escape');
      assert.equal(await dialog.count(),0);
      assert.equal(await entry.evaluate(el=>el===document.activeElement),true);
      await entry.click(); await receipt.click();
      await detail.waitFor();
      await p.evaluate(()=>showLogin('Тест завершения сессии'));
      assert.equal(await p.locator('#atq,#tasksModal').count(),0);
      assert.equal(await p.locator('#login').evaluate(el=>!!el.closest('[inert]')),false);
      assert.equal(await p.evaluate(()=>document.body.style.overflow),'');
      assert.deepEqual(errors,[]);
      console.log(`PASS ${role}, ${width}px, ${colorScheme}: section entry, role, count, layout, nested keyboard focus, auth cleanup`);
      await ctx.close();
    }
  } finally { if(browser) await browser.close(); await new Promise(resolve=>server.close(resolve)); }
})().catch(err=>{console.error(err);process.exitCode=1;});
