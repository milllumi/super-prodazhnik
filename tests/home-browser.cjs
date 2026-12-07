const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname,'..');
const MIME = {'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'};
(async()=>{
  const server = http.createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,'http://127.0.0.1');
      const f=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
      if (!f.startsWith(root+path.sep)) throw new Error('test server path');
      res.setHeader('content-type',MIME[path.extname(f)]||'application/octet-stream');
      res.end(await fs.readFile(f));
    }catch(e){res.writeHead(404).end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {}),args:['--no-sandbox']});
  try {
    for(const spec of [{role:'seller',width:320,dark:true},{role:'manager',width:390,dark:false},{role:'manager',width:768,dark:true,utt:true},{role:'tm',width:1366,dark:false}]){
      const ctx=await browser.newContext({viewport:{width:spec.width,height:900},hasTouch:spec.width<900,colorScheme:spec.dark?'dark':'light',reducedMotion:'reduce',serviceWorkers:'block'});
      await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
      await ctx.addInitScript(()=>{ if (!sessionStorage.getItem('home-test')){ localStorage.setItem('ny','1'); sessionStorage.setItem('home-test','1'); } });
      const p=await ctx.newPage(), errors=[];
      p.on('pageerror',e=>errors.push(e.message));
      await p.clock.setFixedTime(new Date('2026-12-10T12:00:00Z'));
      await p.goto(origin+'/', {waitUntil:'domcontentloaded'});
      await p.locator('#btnIntranet').click();
      await p.locator('[data-demo="'+spec.role+'"]').click();
      if(spec.utt){
        await p.waitForFunction(()=>window.eval('DATA?.roleTitle===\'РТТ\''));
        await p.evaluate(()=>{ paint({...DATA,roleTitle:'УТТ'}); });
      }
      const focus = p.locator('[data-home="'+spec.role+'"]');
      // Acknowledge local demo release notes, if shown.
      await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
      if(await p.locator('#newsGate').isVisible()){
        const unread=p.locator('#newsGate [data-read]:enabled');
        while(await unread.count()) await unread.first().click();
        await p.locator('#ngGo').click();
        await p.locator('#newsGate').waitFor({state:'hidden'});
      }
      await p.locator('#btnTheme').click();await p.locator('#themeLayout').check();await p.locator('#thX').click();
      await focus.waitFor({state:'visible'});
      await p.locator('#nyTimer').waitFor({state:'visible'});
      assert.ok(await p.evaluate(()=>{
        const focus=document.querySelector('[data-home]'), season=document.querySelector('#nyTimer');
        return season.getBoundingClientRect().top>=focus.getBoundingClientRect().bottom-1 && season.getBoundingClientRect().height<76;
      }));
      await p.locator('#nyTimer button').click();
      assert.equal(await p.locator('#nyTimer').count(),0);
      if(spec.role==='seller'){
        await focus.getByRole('heading',{name:'План на смену'}).waitFor();
        assert.match(await focus.locator('.home-rows').innerText(),/За месяц/);
        assert.match(await focus.locator('footer').innerText(),/не за текущую смену/);
        assert.equal(await focus.locator('[data-home-task-open]').count(),0);
      } else {
        const label=spec.role==='tm'?'Отклонения по салонам':'Точки, где нужно внимание';
        await focus.getByRole('heading',{name:label}).waitFor();
        assert.ok(await p.evaluate(()=>{
          const visible=[...document.querySelectorAll('[data-home-salon]:not([data-home-salon="all"])')];
          return visible.length>0&&visible.every(b=> DATA.salons[+b.dataset.homeSalon] && b.getAttribute('aria-label').includes(DATA.salons[+b.dataset.homeSalon].name));
        }));
        await focus.getByRole('button',{name:'К разбору'}).click();
        assert.equal(await p.locator('[data-tk="rev"]').getAttribute('aria-pressed'),'true');
        await p.keyboard.press('Escape');
        await focus.locator('[data-home-salon]:not([data-home-salon="all"])').first().click();
        await p.waitForFunction(()=>document.querySelector('#wrap').dataset.tab==='analytics'&&document.querySelector('[data-an-tab=risk][aria-selected=true]'));
        assert.equal(await p.evaluate(()=>SEL==='all'),false);
      }
      if(spec.role==='seller'){
        assert.equal(await p.locator('#btnTasks').isVisible(),false);
        if(spec.width<900)await p.locator('#mnav [data-mt=rating]').click();
        else assert.ok(await p.locator('#sellerRail #ratingCard').isVisible());
        assert.equal(await p.locator('#wrap').getAttribute('data-tab'),spec.width<900?'rating':'main');
      }else if(spec.width<900){
        const nav=p.locator('#mnav [data-mt="__tasks"]');
        assert.match(await nav.innerText(),/Задания/);
        const tab=await p.locator('#wrap').getAttribute('data-tab');
        await nav.click();
        await p.locator('#tasksModal').waitFor({state:'visible'});
        assert.equal(await nav.getAttribute('aria-expanded'),'true');
        assert.equal(await p.locator('#wrap').getAttribute('data-tab'),tab);
        await p.keyboard.press('Escape');
        await p.locator('#tasksModal').waitFor({state:'hidden'});
        assert.equal(await nav.getAttribute('aria-expanded'),'false');
        assert.equal(await p.locator('#btnTasks').isVisible(),false);
        await p.locator('#mnav [data-mt="__more"]').click();
        const attachment=p.locator('#msheet [data-mt="attach"]');
        await attachment.click();
        assert.equal(await p.locator('#wrap').getAttribute('data-tab'),'attach');
      }else {
        assert.equal(await p.locator('#btnTasks').isVisible(),true);
        assert.equal(await p.locator('#mnav').isVisible(),false);
      }
      assert.equal(await p.locator('#nyTimer').count(),0);
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1));
      assert.deepEqual(errors,[]);
      console.log('PASS home '+(spec.utt?'УТТ':spec.role)+' '+spec.width+' '+(spec.dark?'dark':'light'));
      await ctx.close();
    }
  } finally { await browser.close(); await new Promise(r=>server.close(r)); }
})().catch(err=>{console.error(err);process.exitCode=1;});
