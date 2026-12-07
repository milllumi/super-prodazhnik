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
      res.end(await fs.readFile(file));
    } catch {res.statusCode=404;res.end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  let browser;
  try {
    browser=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {}), args:['--no-sandbox']});
    for(const [width,role,renewed] of [[390,'tm',true],[1440,'manager',false],[1440,'tm',true],[390,'seller',true]]){
      const ctx=await browser.newContext({viewport:{width,height:900},colorScheme:width<600?'dark':'light',reducedMotion:'reduce',serviceWorkers:'block'});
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
      if(renewed){
        await p.locator('#btnTheme').click();
        await p.locator('#themeLayout').check();
        await p.locator('#thX').click();
      }
      await p.evaluate(()=>{
        const original=api;
        const tm=vmrMe()||'Территория';
        const grid=[
          ['ТМ','ТТ','Дата','Неделя','ФИО','Сценарий','1. Приветствие','Оценка'],
          [tm,'Салон Север','01.01.2021','53','Офиц Янв','Продажа','0','70%'],
          [tm,'Салон Юг','04.01.2021','1','Офиц Вторая','Продажа','0','72%'],
          [tm,'Салон Юг','06.01.2021','1','Ровно порог','Продажа','1','80%'],
          [tm,'Салон Юг','03.01.2021','1','Офиц Явная','Продажа','0','63%']
        ];
        const items=[
          {id:'m-dec',tt:'Салон Север',date:'31.12.2020',fio:'Руч Декабрь',score:66},
          {id:'m-jan',tt:'Салон Север',date:'01.01.2021',fio:'Руч Январь',score:68},
          {id:'m-week',tt:'Салон Юг',date:'08.01.2021',fio:'Руч Вторая',score:67},
          {id:'m-unauth',tt:'Салон Скрытый',date:'08.01.2021',fio:'Чужой акт',score:17}
        ].map(x=>({...x,scen:'Продажа',answers:{'1':0},inSalon:x.id!=='m-unauth',received:x.id!=='m-unauth'}))
         .filter(x=>vmrRole()!=='tm'||x.inSalon);
        api=function(q){
          if(q.action==='vmr_mine'||(q.action==='tm_report'&&q.name==='vmr'))return Promise.resolve({grid});
          if(q.action==='vmr_manual_get')return Promise.resolve({tm:vmrRole()==='tm',items});
          return original(q);
        };
        ANCACHE={}; MYVMR=null;
      });
      if(width<=900){
        let e=p.locator('#mnav [data-mt="vmr"]');
        if(!await e.isVisible()){
          await p.locator('#mnav [data-mt="__more"]').click();e=p.locator('#msheet [data-mt="vmr"]');
        }
        await e.click();
      }else await p.locator('#tabseg [data-tab="vmr"]').click();
      const review=p.locator('#anVmr #vmrReview');
      await review.waitFor();
      const filters=review.getByRole('group',{name:'Фильтры раздела На разбор'});
      const month=filters.getByLabel('Месяц',{exact:true}), week=filters.getByLabel('Неделя',{exact:true}), shop=filters.getByLabel('Торговая точка',{exact:true});
      const matched=review.locator('.rv-body [data-ri]');
      await review.locator('[data-vmr-review="low"]').click();
      assert.equal(await matched.count(),6);
      assert.equal(await shop.locator('option[value="Салон Скрытый"]').count(),0);
      assert.match(await week.locator('option[value="2020-W53"]').textContent(),/2020.*53.*28\.12.*03\.01/s);
      assert.equal(await week.locator('option[value="2021-W01"]').textContent(),'2021 · Нед. 1');
      const originalGlobal=await p.evaluate(()=>JSON.stringify(VMRS));
      await week.selectOption('2020-W53');
      assert.equal(await matched.count(),3);
      await month.selectOption('2021-01');
      assert.equal(await matched.count(),2);
      assert.equal(await month.evaluate(el=>el===document.activeElement),true);
      await shop.selectOption('Салон Юг');
      assert.equal(await matched.count(),0);
      assert.equal(await review.getByText('По фильтрам разбора проверок нет.').count(),1);
      assert.equal(await p.evaluate(()=>JSON.stringify(VMRS)),originalGlobal,'local review does not modify global settings');
      await filters.getByRole('button',{name:'Сбросить фильтры разбора'}).click();
      assert.equal(await matched.count(),6);
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1));

      await week.selectOption('2021-W01');
      assert.equal(await matched.count(),3,'explicit MMB W01 kept even where ISO week differs');
      const entry=p.locator(width<=900?'#mnav [data-mt="__tasks"]':'#btnTasks');
      if(await entry.isVisible())await entry.click();
      else await p.evaluate(()=>{tasksOpen();}); // classic theme uses its existing desktop trigger
      const dialog=p.getByRole('dialog',{name:'Задания'});
      await dialog.locator('[data-tk=rev]').click();
      const area=dialog.getByRole('group',{name:'Фильтры раздела На разбор'});
      const tw=area.getByLabel('Неделя',{exact:true}), tm=area.getByLabel('Месяц',{exact:true}), ts=area.getByLabel('Торговая точка',{exact:true});
      const rows=dialog.locator('#tkBody [data-ri]');
      await rows.first().waitFor();
      assert.equal(await rows.count(),6);
      await tw.selectOption('2020-W53');
      await tm.selectOption('2021-01');
      await ts.selectOption('Салон Север');
      assert.equal(await rows.count(),2);
      await dialog.locator('.tk-vmr-filter summary').click();
      const src=dialog.locator('[data-vmr-filter="source"]');
      await src.selectOption('manual');
      assert.equal(await rows.count(),1);
      assert.match(await rows.first().innerText(),/Ручной замер/);
      await src.selectOption('official');
      assert.equal(await rows.count(),1);
      assert.match(await rows.first().innerText(),/Отчёт ММБ/);
      await area.getByRole('button',{name:'Сбросить фильтры разбора'}).click();
      assert.equal(await rows.count(),3);
      await dialog.getByRole('button',{name:'Сбросить фильтры',exact:true}).click();
      assert.equal(await rows.count(),6);
      await p.keyboard.press('Escape');
      assert.equal(await review.locator('[data-review-period=week]').inputValue(),'2021-W01');
      assert.deepEqual(errors,[]);
      console.log(`PASS ${role}, ${width}px, ${renewed?'renewed':'classic'}: VMR + Tasks, source, UTC ISO boundaries, role isolation, 80% exclusion, reset and focus`);
      await ctx.close();
    }
  } finally { if(browser) await browser.close(); await new Promise(resolve=>server.close(resolve)); }
})().catch(err=>{console.error(err);process.exitCode=1;});
