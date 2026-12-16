const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const fixtures={month:'Декабрь 2026',groups:['Услуги'],weeks:[{label:'1–7 дек'}],rows:[{name:'Ольга Тестова',role:'Продавец',tt:'Салон Север',ttFull:'Салон Север · Проспект 12',groups:{'Услуги':6000},wk:[6000],wkg:{'Услуги':[6000]},rate:180,workH:60,planH:150,perH:100,total:6000,fc:15000,prot:true,protNow:4800,protFc:12000,fcProt:27000,totalProt:10800,salary:7000,salaryFc:17500}]};
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
  const pathName=new URL(req.url,'http://127.0.0.1').pathname, f=path.resolve(root,'.'+(pathName==='/'?'/index.html':pathName));
  if(!f.startsWith(root+'/'))throw Error();
  res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));
 }catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const executablePath=process.env.CHROMIUM,browser=await chromium.launch({...(executablePath?{executablePath}:{}),args:['--no-sandbox']});
 try{
 const themes=['classic','pixel','style','comic'];
 const cases=[[1440,'light'],[1440,'dark'],[390,'light'],[320,'dark']];
 await Promise.all(cases.map(async([width,scheme])=>{
  const c=await browser.newContext({viewport:{width,height:900},hasTouch:width<600,colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:true});
  await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="tm"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.evaluate(report=>{
    const before=api, salons=['ТЦ Северный','ТЦ Южный'];
    const row={kind:'day',title:'Карточка теста',dir:'Детали продаж',salons,pct:false,
      days:['01.12.2026','02.12.2026','03.12.2026'],plan:[2,4,8],v:[[1,2],[3,4],[5,6]],tot:[9,12],sums:[{label:'Проверка',vals:[10,20]}]};
    api=(params,opts)=>params.action==='dl_bonus'?Promise.resolve(report):params.action==='cards_get'?Promise.resolve({cards:[row],salons,by:params.by}):before(params,opts);
  },fixtures);
  for(const preset of (process.env.ONE_THEME?[process.env.ONE_THEME]:themes)){
   await p.evaluate(({preset,scheme})=>{store.set(themeKey(),JSON.stringify({pre:preset,scheme,layout:true}));themeLoad();},{preset,scheme});
   for(const stage of ['results','dayres','days','summary','reports','diag','attach','pulse','analytics','dl','teambonus','auth','access','vmr','pivot','tariffs','cards','recon','receiptquality','links','tmbonus','bonus']){
    await p.evaluate(s=>{scrollTo(0,0);setTab(s);},stage);
    const panel=p.locator(stage==='forecast'?'#anRisk':'#m-'+stage);
    if(!(await panel.isVisible()))continue;
    if(stage==='dl'){
     await panel.locator('[data-dlv=bonus]').click();await panel.locator('.dl-prot').waitFor();
    }
    await p.waitForTimeout(120);
    const result=await panel.evaluate((el,{mobile})=>{
      const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';
      const text=e=>e.textContent.trim();
      const rank=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,end:r.right,base:r.bottom};};
      const fail=[], toolbars=[...el.querySelectorAll('.hx>.xt:has(button[data-x])')].filter(visible);
      const overlaps=(a,b)=>a.x<b.end-1&&a.end>b.x+1&&a.y<b.base-1&&a.base>b.y+1;
      for(const rail of toolbars){
        if(!rail.hasAttribute('data-rb-tools')||getComputedStyle(rail).position==='absolute')fail.push(['absolute or unstyled rail',rail.parentElement.className]);
        const owner=rail.parentElement, buttons=[...rail.querySelectorAll('button')].filter(visible), c=rank(owner);
        const direct=owner.matches('#m-cards .cc-card[data-super-card], #m-analytics .cc-card[data-super-card], #m-reports #rpBody[data-super-card-view] .cc-card[data-super-card]');
        if(direct){
          if(JSON.stringify(buttons.map(text))!==JSON.stringify(['График','Карточка','Текст','Excel']))fail.push(['approved direct actions',owner.className,buttons.map(text)]);
        }else if(buttons.length>2)fail.push(['more than two visible actions',owner.className,buttons.map(text)]);
        const heading=owner.querySelector(':scope > :is(h2,h3,[data-rd-title],.rp-dh,.rp-h,.rp-mh,.an4-cardhead,[data-rb-heading],header)');
        const body=[...owner.children].filter(e=>e!==rail&&e!==heading&&visible(e)&&e.matches('.tbl,.mtable,.rp-gridw,.rp-chart,.bars,.an-svg,.rp-svg,.tp-chart-host,.rp-sal,.rp-mx,.rp-cards,.dm-scroll,.cc-layout')).map(rank);
        const headingRects=[];
        if(heading){
          const walker=document.createTreeWalker(heading,NodeFilter.SHOW_TEXT);
          const range=new Range();
          for(let node=walker.nextNode();node;node=walker.nextNode()){
            const value=node.textContent, trim=value.trim();if(!trim||!visible(node.parentElement))continue;
            const start=value.indexOf(trim);range.setStart(node,start);range.setEnd(node,start+trim.length);
            headingRects.push(...Array.from(range.getClientRects()).filter(r=>r.width>0&&r.height>0).map(r=>({x:r.x,y:r.y,w:r.width,h:r.height,end:r.right,base:r.bottom})));
          }
          headingRects.push(...[...heading.querySelectorAll('button,input,select,a')].filter(visible).map(rank));
        }
        for(const [i,b] of buttons.entries()){
          const q=rank(b), label=b.querySelector('.copy-card-label'), rect=label?rank(label):null;
          const item={card:heading?text(heading).slice(0,55):owner.className,action:text(b),q};
          if(b.scrollWidth>b.clientWidth+1||rect&&(rect.x<q.x-1||rect.end>q.end+1))fail.push(['caption',item]);
          if(q.x<c.x-1||q.end>c.end+1||q.x< -1||q.end>innerWidth+1)fail.push(['owner/viewport',item,{c}]);
          if(mobile&&q.h<43.8)fail.push(['touch',item]);
          if(getComputedStyle(b).textAlign!=='center')fail.push(['caption alignment',item]);
          if(body.some(h=>overlaps(q,h)))fail.push(['data overlap',item]);
          if(!b.getAttribute('aria-label'))fail.push(['name',item]);
          if(buttons.slice(i+1).some(other=>overlaps(q,rank(other))))fail.push(['actions overlap',item]);
          if(headingRects.some(h=>overlaps(q,h)))fail.push(['heading overlap',item]);
        }
      }
      const fields=[...el.querySelectorAll('#rdl-column,#rdl-bonus-jump,select[data-cc-select],.an4 select,.fc2 select,.tp select,.dy select,.bpg-filterbar select,.ar-tools select')].filter(visible);
      for(const f of fields){
        const r=rank(f);
        if(mobile&&r.h<43.8||r.x< -1||r.end>innerWidth+1)fail.push(['native field geometry',f.id,r]);
      }
      return {fail,toolbars:toolbars.length,fields:fields.length};
    },{mobile:width<600});
    if(process.env.AUDIT_ONLY&&result.toolbars)console.log('AUDITED',width,scheme,preset,stage,result.toolbars);
    if(result.fail.length)console.log('FAIL',width,scheme,preset,stage,JSON.stringify(result.fail));
    if(!process.env.AUDIT_ONLY)assert.deepEqual(result.fail,[],JSON.stringify({width,scheme,preset,stage,result}));
    if(stage==='cards'){
      const card=panel.locator('.rp-dir').first();
      const tool=card.locator(':scope > .xt');
      await tool.locator(':scope > .cc-copy-slot .chart-copy-btn').waitFor();
      const buttons=tool.locator('button:visible');
      assert.deepEqual(await buttons.allTextContents(),['График','Карточка','Текст','Excel']);
      assert.equal(await tool.locator(':scope > .rb-more:visible').count(),0);
      await buttons.first().scrollIntoViewIfNeeded();
      const before=await card.boundingBox(),plotBefore=await card.locator('.cc-plot').boundingBox();
      await buttons.first().focus();await p.keyboard.press('Tab');
      assert.equal(await p.evaluate(()=>document.activeElement?.dataset.x),'img');
      await p.keyboard.press('Tab');
      assert.equal(await p.evaluate(()=>document.activeElement?.dataset.x),'txt');
      await p.keyboard.press('Tab');
      assert.equal(await p.evaluate(()=>document.activeElement?.dataset.x),'xl');
      const after=await card.boundingBox(),plotAfter=await card.locator('.cc-plot').boundingBox();
      assert.equal(after.height,before.height);
      assert.equal(plotAfter.height,plotBefore.height);
      if(process.env.SHOTS&&preset==='style'&&(width===1440&&scheme==='light'||width===320&&scheme==='dark')){
        const snapshotCss=await p.addStyleTag({content:'body.isdemo::after,#mnav{visibility:hidden!important}'});
        await card.screenshot({path:path.join(process.env.SHOTS,width===1440?'report-actions-desktop.png':'report-actions-mobile.png'),animations:'disabled'});
        await snapshotCss.evaluate(e=>e.remove());
      }
    }
    if(stage==='dl'){
      const dl=panel.locator('#dlBody .hx').first();
      const copy=dl.getByRole('button',{name:'Копировать карточку целиком как изображение'});
      await copy.focus();await p.keyboard.press('Escape');
      assert.ok(await copy.evaluate(b=>document.activeElement===b));
      assert.equal(await dl.locator('[data-x=txt]').count(),0);
      assert.equal(await panel.locator('.dl-prot [data-x=img]').count(),1);
      if(preset==='style'){
        const first=await dl.evaluate(el=>cardToBlob(el).then(x=>[x.type,x.size]));
        assert.equal(first[0],'image/png');assert.ok(first[1]>3000);
      }
    }
   }
   console.log('PASS',width,scheme,preset);
  }
  assert.deepEqual(error,[]);
  await c.close();
 }));
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
