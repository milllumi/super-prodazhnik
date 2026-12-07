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
    for(const [width,height,colorScheme,role] of [[390,844,'dark','seller'],[1440,900,'light','tm']]){
      const ctx=await browser.newContext({viewport:{width,height},colorScheme,reducedMotion:'reduce',serviceWorkers:'block'});
      await ctx.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
      await ctx.addInitScript(()=>localStorage.setItem('ny','0'));
      const p=await ctx.newPage(); p.setDefaultTimeout(7500); const errors=[];
      p.on('pageerror',err=>errors.push(err.message));
      await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
      await p.locator('#btnIntranet').click();
      await p.locator('[data-demo="'+role+'"]').click();
      await p.locator('#app').waitFor({state:'visible',timeout:10000});
      if (await p.locator('#newsGate').isVisible()) {
        const unread = p.locator('#newsGate [data-read]:enabled');
        while (await unread.count()) await unread.first().click();
        await p.locator('#ngGo').click();
        await p.locator('#newsGate').waitFor({state:'hidden'});
      }
      await p.evaluate(async role=>{
        const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow'}).format(new Date(Date.now()-864e5));
        const rows=demoManualAll(), item=rows.find(r=>r.fio==='Иванов Демо');
        if (role==='tm') {
          item.alertDay=day;
          store.set('demoManualVmr2',JSON.stringify(rows));
        } else {
          store.set('demoManualNotices',JSON.stringify([{to:demoManualKey(),id:'current-manual',t:new Date().toISOString(),kind:'vmr',title:'На вас отправлен ручной замер ВМР',text:'Откройте анкету в «Заданиях».',tab:'vmr_manual:'+item.id}]));
        }
        await notifPoll();
      },role);
      await p.locator('#btnBell').click();
      if (role==='tm') {
        const digest=p.getByRole('button',{name:/Сводка ручных замеров ВМР/});
        await digest.waitFor(); assert.equal(await digest.count(),1);
        await digest.click();
        await p.locator('#tkBody [data-vmr-scope="all"]').waitFor();
        assert.equal(await p.locator('#tkBody [data-vmr-scope="all"]').getAttribute('aria-pressed'),'true');
      }else{
        await p.getByRole('button',{name:/На вас отправлен ручной замер ВМР/}).click();
        await p.locator('.vm-modal').getByText('Демонстрационная проверка сотрудника.').waitFor();
      }
      assert.deepEqual(errors,[]);
      console.log('PASS '+role+' '+width+'×'+height+' — notification bell opens authorized manual VMR view');
      await ctx.close();
    }
  } finally { if(browser) await browser.close(); await new Promise(resolve=>server.close(resolve)); }
})().catch(err=>{console.error(err);process.exitCode=1;});
