const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
(async()=>{
  const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'};
  const server=http.createServer(async(req,res)=>{try{
    const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
    if(!f.startsWith(root+'/'))throw Error();
    res.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));
  }catch{res.statusCode=404;res.end();}});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
  const b=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM}:{}),args:['--no-sandbox']});
  try {
    await Promise.all([[1440,false],[390,true],[320,true]].map(async([width,mobile])=>{
      const c=await b.newContext({viewport:{width,height:900},hasTouch:mobile,serviceWorkers:'block',reducedMotion:'reduce'});
      await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
      await c.addInitScript(()=>localStorage.setItem('ny','0'));
      const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
      await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
      await p.locator('#btnIntranet').click();await p.locator('[data-demo="tm"]').click();
      await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
      if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
      await p.evaluate(()=>{
        const before=api, salons=['ТЦ Северный','ТЦ Южный'];
        const row={kind:'day',title:'Карточка теста',dir:'Детали продаж',salons,pct:false,
          days:['01.12.2026','02.12.2026','03.12.2026'],plan:[2,4,8],v:[[1,2],[3,4],[5,6]],tot:[9,12],sums:[{label:'Проверка',vals:[10,20]}]};
        const employee={kind:'emp',title:'По сотрудникам',total:11,rows:[{name:'Тест Один',days:2,n:11}]};
        api=(params,opts)=>params.action==='cards_get'?Promise.resolve({cards:params.by==='emp'?[employee]:[row],salons,by:params.by}):before(params,opts);
      });
      const visit=async k=>await p.evaluate(k=>{scrollTo(0,0);setTab(k);},k);
      async function change(style,mode){
        await p.locator('#btnTheme').click();
        const layout=p.locator('#themeLayout');
        if(!await layout.isChecked())await layout.check();
        await p.locator('#themePanel [data-pre="'+style+'"]').click();
        await p.locator('#thSchemeSelect').selectOption(mode);
        await p.evaluate(()=>{const x=document.querySelector('#thX');if(x.getClientRects().length)x.click();});
        await p.waitForFunction(([s,m])=>document.documentElement.dataset.pre===s&&document.documentElement.dataset.theme===m,[style,mode]);
      }
      const controls=async scope=>await p.locator(scope).evaluate(el=>{
        const buttons=[...el.querySelectorAll('button[data-dlv],button[data-cpg],button[data-an-tab],button[data-rp],.chart-copy-btn,.xt [data-x],select')].filter(n=>n.getClientRects().length);
        const overflow=[];
        for(const n of buttons){const r=n.getBoundingClientRect();if(r.right>innerWidth+1||r.left< -1)overflow.push([n.textContent.trim(),r.left,r.right]);}
        return {overflow,tap:buttons.filter(n=>!n.matches('select')||n.closest('.an4,.cc-readout,.rdl-column-nav,.rdl-quick,.fc2')).map(n=>n.getBoundingClientRect().height),width:document.documentElement.scrollWidth};
      });
      const themes=['classic','pixel','style','comic'];
      for(const preset of themes) {
        const mode= (width===1440)===(themes.indexOf(preset)%2===0)?'light':'dark';
        await change(preset,mode);
        await visit('cards');
        const cards=p.locator('#m-cards');
        const initial=cards.locator('[data-cpg=salons]'),emp=cards.locator('[data-cpg=emp]');
        if(await emp.getAttribute('aria-pressed')==='true')await initial.click();
        await cards.locator('h2',{hasText:'Карточка теста'}).waitFor();
        const card=cards.locator('.rp-dir').first();
        const chart=card.locator('.chart-copy-btn').first();
        await chart.waitFor();
        assert.equal(await chart.textContent(),'График');
        const title=card.locator('h2').first();
        assert.equal(await card.locator('[data-x=img] .copy-card-label').textContent(),'Карточка');
        assert.equal(await card.locator('[data-x=txt] .copy-card-label').textContent(),'Текст');
        assert.equal(await card.locator('[data-x=xl] .copy-card-label').textContent(),'Excel');
        assert.equal(await card.locator('svg.cc-plot[tabindex="0"]').count(),1);
        assert.equal(await card.locator('select[data-cc-select]').count(),0);
        assert.equal(await card.locator('[data-x=img] .copy-card-label').count(),1);
        const box=await title.boundingBox();
        await initial.focus();
        await p.keyboard.press('End');
        const focus=await emp.evaluate(e=>({style:getComputedStyle(e).outlineStyle, visible:e.matches(':focus-visible')}));
        assert.deepEqual(focus,{style:'solid',visible:true});
        await emp.evaluate(e=>{if(e!==document.activeElement||e.getAttribute('aria-pressed')!=='true')throw Error('Cards mode or focus lost');});
        await cards.locator('.rp-emp').waitFor();
        const employee=await controls('#m-cards');
        assert.deepEqual(employee.overflow,[]);
        await p.keyboard.press('Home');
        await cards.locator('h2',{hasText:'Карточка теста'}).waitFor();
        await chart.waitFor();
        const again=await title.boundingBox();
        assert.ok(Math.abs(again.width-box.width)<1,JSON.stringify({box,again}));
        const current=await controls('#m-cards');
        assert.deepEqual(current.overflow,[]);
        if(mobile)assert.ok(current.tap.every(h=>h>=44),JSON.stringify({current,preset,mode,width}));
        const modeStyle=await initial.evaluate(b=>[getComputedStyle(b).backgroundColor,getComputedStyle(b).borderRadius]);
        assert.notEqual(modeStyle[0],'rgba(0, 0, 0, 0)');
        assert.equal(modeStyle[1],({classic:8,pixel:17,style:7,comic:4})[preset]+'px');
        await visit('analytics');
        const at=p.locator('#m-analytics .an4-tab');
        await at.first().waitFor();
        assert.equal(await at.count(),3);
        assert.equal(await at.nth(1).locator('svg').count(),1);
        await at.first().focus();
        await p.keyboard.press('End');
        assert.equal(await at.nth(2).getAttribute('aria-selected'),'true');
        await p.keyboard.press('Home');
        assert.equal(await at.first().getAttribute('aria-selected'),'true');
        assert.deepEqual((await controls('#m-analytics')).overflow,[]);
        if(width===1440||preset==='comic'){
          await visit('dl');
          const drug=p.locator('#m-dl button[data-dlv]');
          await drug.first().waitFor();
          await drug.first().focus();await p.keyboard.press('End');
          assert.equal(await drug.last().getAttribute('aria-pressed'),'true');
          assert.deepEqual((await controls('#m-dl')).overflow,[]);
          await visit('reports');
          await p.locator('#m-reports .rp-chips button:visible,#m-reports #rpKind:visible').first().waitFor();
          assert.deepEqual((await controls('#m-reports')).overflow,[]);
          await visit('forecast');
          await p.locator('#m-forecast .fc2').waitFor();
          assert.deepEqual((await controls('#m-forecast')).overflow,[]);
        }
        console.log('PASS',width,preset,mode,'themed geometry, visible captions and export labels, mode/focus, native selects, no viewport overflow');
      }
      assert.deepEqual(error,[]);
      await c.close();
    }));
  }finally{await b.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1);});
