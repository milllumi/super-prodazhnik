const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname,'..');
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css'};
(async()=>{
  const server=http.createServer(async(req,res)=>{
    const part=new URL(req.url,'http://127.0.0.1').pathname;
    try {
      const file=path.join(root,part==='/'?'index.html':part);
      res.setHeader('content-type',mime[path.extname(file)]||'application/octet-stream');
      res.end(await fs.readFile(file));
    } catch {res.statusCode=404;res.end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  let browser;
  try {
    browser=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {}),args:['--no-sandbox']});
    for (const [width,height,colorScheme] of [[1440,900,'light'],[360,800,'dark']]){
      const ctx=await browser.newContext({viewport:{width,height},colorScheme,reducedMotion:'reduce',serviceWorkers:'block'});
      await ctx.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
      await ctx.addInitScript(()=>localStorage.setItem('ny','0'));
      const p=await ctx.newPage(); p.setDefaultTimeout(7500); const errors=[];
      p.on('pageerror',err=>errors.push(err.message));
      await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
      await p.locator('#btnIntranet').click();
      await p.locator('[data-demo="tm"]').click();
      await p.locator('#app').waitFor();
      // Wait until the mandatory news response is rendered; #app is visible earlier.
      await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
      await p.locator('#siteBoot .sl-screen').waitFor({state:'hidden'});
      if (await p.locator('#newsGate').isVisible()) {
        const unread=p.locator('#newsGate [data-read]:enabled');
        while (await unread.count()) await unread.first().click();
        await p.locator('#ngGo').click();
        await p.locator('#newsGate').waitFor({state:'hidden'});
      }
      await p.evaluate(()=>{
        window.testChanges=[];
        const rawApi=api;
        api=async (body,opts)=>{
          if (body.action!=='grants_set') return rawApi(body,opts);
          if (!(opts?.signal instanceof AbortSignal)) throw new Error('mutation may retry automatically');
          window.testChanges.push(JSON.parse(JSON.stringify(body)));
          if (window.testGrantError) return {error:window.testGrantError};
          return rawApi(body,opts);
        };
        demoGrants.G=[
          {key:'smirn',name:'Смирнова Анна Олеговна',role:'УТТ',until:new Date(Date.now()+864e5).toISOString(),by:'ТМ & партнёр',active:true,revoked:false,sections:['reports','cards']},
          {key:'ivanov',name:'Иванов Пётр Андреевич <без тега>',role:'РТТ',until:new Date(Date.now()-864e5).toISOString(),by:'ТМ Демо',active:false,revoked:false,sections:['vmr']},
          {key:'kuz',name:'Кузнецов Илья Сергеевич',role:'РТТ',until:new Date(Date.now()-864e5).toISOString(),by:'ТМ Демо',active:false,revoked:true,sections:['analytics']}
        ];
        setTab('access');
      });
      const pane = p.locator('#m-access'), list=p.locator('#grcList'), changes=()=>p.evaluate(()=>window.testChanges);
      const review=p.locator('#grGo'), dialog=p.locator('#grConfirm'), confirm=p.locator('[data-gr-confirm]');
      await pane.getByRole('heading',{name:'Доступы',exact:true}).waitFor();
      assert.equal(await pane.locator('[data-grs]:checked').count(),0);
      assert.equal(await pane.locator('[data-grd="7"]').getAttribute('aria-pressed'),'true');
      assert.equal(await pane.locator('[data-gr-view="active"]').textContent(),'Действующие · 1');
      await pane.locator('[data-gr-view="history"]').click();
      assert.match(await list.innerText(),/Истёк/);
      assert.match(await list.innerText(),/Отозван/);
      await list.getByText('Иванов Пётр Андреевич <без тега>',{exact:true}).waitFor();
      assert.equal(await list.locator('[data-grrev]').count(),0);
      await pane.locator('[data-gr-view="active"]').click();
      await pane.locator('#grWho').selectOption('smirn');
      await review.click();
      await pane.getByRole('status').getByText('Отметьте хотя бы один раздел').waitFor();
      assert.deepEqual(await changes(),[]);
      await pane.locator('[data-grs="dl"]').check();
      await pane.locator('[data-grs="vmr"]').check();
      await pane.locator('[data-grd="0"]').click();
      const last=await pane.locator('#grDate').getAttribute('max');
      await pane.locator('#grDate').fill(last);
      await review.click();
      await dialog.getByRole('heading',{name:'Проверить изменение доступа'}).waitFor();
      const details=await dialog.innerText();
      assert.match(details,/Новый срок и разделы заменят текущий доступ/);
      assert.match(details,/По всей сети: Сотрудники ДЛ/);
      assert.match(details,/ВМР: только закреплённые/);
      assert.match(details,/МСК/);
      assert.deepEqual(await changes(),[]);
      await p.keyboard.press('Escape');
      await dialog.waitFor({state:'hidden'});
      assert.equal(await review.evaluate(el=>document.activeElement===el),true);
      assert.deepEqual(await changes(),[]);
      await review.click();
      await confirm.click();
      await pane.getByText(/Доступ открыт до/).waitFor();
      assert.deepEqual(await changes(),[{action:'grants_set',token:'demo',key:'smirn',untilDate:last,sections:['dl','vmr']}]);
      assert.equal(await pane.locator('[data-grs]:checked').count(),0);
      const revoke=list.locator('[data-grrev="smirn"]');
      await revoke.click();
      await dialog.getByRole('heading',{name:'Отозвать доступ?'}).waitFor();
      assert.equal((await changes()).length,1);
      await dialog.locator('[data-gr-cancel]').click();
      assert.equal((await changes()).length,1);
      await revoke.click();
      await confirm.click();
      await pane.getByText('Доступ отозван.',{exact:true}).waitFor();
      assert.deepEqual((await changes()).at(-1),{action:'grants_set',token:'demo',key:'smirn',revoke:true});
      await pane.locator('[data-gr-view="history"]').click();
      assert.match(await list.innerText(),/Отозван/);

      // A stale confirmation does not send anything after the role changes.
      await pane.locator('#grWho').selectOption('ivanov');
      await pane.locator('[data-grs="reports"]').check();
      await review.click();
      await p.evaluate(()=>{ DATA={...DATA,roleTitle:'РТТ',canLinks:false}; });
      await confirm.click();
      assert.equal((await changes()).length,2);
      const denial = await p.evaluate(()=>{ const html=TMControlAccess.pane({people:[{key:'demo',name:'Не показывать',role:'УТТ'}],grants:[]}); return html; });
      assert.match(denial,/только ТМ/); assert.doesNotMatch(denial,/Не показывать|grGo/);
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
      assert.deepEqual(errors,[]);
      console.log('PASS '+width+'×'+height+' '+colorScheme+' — status/history, required scopes, Moscow date, confirmed grant/revoke and unauthorized guard');
      await ctx.close();
    }
  } finally { if(browser) await browser.close(); await new Promise(resolve=>server.close(resolve)); }
})().catch(err=>{console.error(err);process.exitCode=1;});
