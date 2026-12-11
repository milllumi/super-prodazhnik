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
 for(const [width,scheme] of cases){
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
   for(const stage of ['dl','cards','analytics','reports','forecast','results','days','dayres']){
    await p.evaluate(s=>{scrollTo(0,0);setTab(s);},stage);
    const panel=p.locator(stage==='forecast'?'#anRisk':'#m-'+stage);
    if(!(await panel.isVisible()))continue;
    if(stage==='dl'){
     const bonusTab=panel.locator('[data-dlv=bonus]');
     try{await bonusTab.click();}catch(e){
      try{console.error('GEOMETRY CLICK DIAGNOSTIC',JSON.stringify({width,scheme,preset,stage,detail:await bonusTab.evaluate(b=>{const r=b.getBoundingClientRect(),cs=getComputedStyle(b),x=r.x+r.width/2,y=r.y+r.height/2,hit=document.elementFromPoint(x,y);return {rect:[r.x,r.y,r.width,r.height],viewport:[innerWidth,innerHeight],scroll:[scrollX,scrollY],display:cs.display,visibility:cs.visibility,pointerEvents:cs.pointerEvents,position:cs.position,disabled:b.disabled,hit:hit?{tag:hit.tagName,id:hit.id,cls:String(hit.className).slice(0,200)}:null,animations:b.getAnimations().map(a=>a.playState),gate:document.getElementById('newsGate')?.getClientRects().length??0};})}));}catch(diag){console.error('GEOMETRY DIAGNOSTIC UNAVAILABLE',String(diag));}
      throw e;
     }
     await panel.locator('.dl-prot').waitFor();
    }
    await p.waitForTimeout(120);
    const result=await panel.evaluate((el,{mobile})=>{
      const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';
      const text=e=>e.textContent.trim();
      const rank=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,end:r.right,base:r.bottom};};
      const fail=[], toolbars=[...el.querySelectorAll('.xt[data-rb-tools]')].filter(visible);
      const overlaps=(a,b)=>a.x<b.end-1&&a.end>b.x+1&&a.y<b.base-1&&a.base>b.y+1;
      for(const rail of toolbars){
        const owner=rail.parentElement, buttons=[...rail.querySelectorAll(':scope>button')].filter(visible), c=rank(owner);
        const heading=owner.querySelector(':scope > :is(h2,h3,[data-rd-title],.rp-dh,.rp-h,.rp-mh,.an4-cardhead,header)');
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
    if(result.fail.length)console.log('FAIL',width,scheme,preset,stage,JSON.stringify(result.fail));
    if(!process.env.AUDIT_ONLY)assert.deepEqual(result.fail,[],JSON.stringify({width,scheme,preset,stage,result}));
    if(stage==='days'&&width===1440){
      const kpi=panel.locator('.tp-stat').filter({has:panel.locator('.xt[data-rb-tools] button[data-x=img]')}).first();
      await kpi.waitFor({state:'visible'});
      const narrow=await kpi.evaluate(card=>{
        const prior=card.getAttribute('style'), button=card.querySelector('.xt[data-rb-tools] button[data-x=img]');
        const label=button.querySelector('.copy-card-label'), icon=button.querySelector('svg');
        const name=button.getAttribute('aria-label'), count=card.querySelectorAll('button[data-x]').length;
        try{
          card.style.setProperty('inline-size','94px','important');
          const q=button.getBoundingClientRect(), l=label.getBoundingClientRect(), c=card.getBoundingClientRect();
          return {fit:button.scrollWidth<=button.clientWidth+1&&l.left>=q.left-1&&l.right<=q.right+1&&q.left>=c.left-1&&q.right<=c.right+1,
            target:q.width>=43.8&&q.height>=33.8,icon:getComputedStyle(icon).display!=='none',
            clipped:getComputedStyle(label).clipPath!=='none',name:!!name&&button.getAttribute('aria-label')===name,
            count:card.querySelectorAll('button[data-x]').length===count};
        }finally{if(prior===null)card.removeAttribute('style');else card.setAttribute('style',prior);}
      });
      assert.deepEqual(narrow,{fit:true,target:true,icon:true,clipped:true,name:true,count:true},'KPI action fits a narrow card independently of viewport');
    }
    if(stage==='dl'){
      const dl=panel.locator('#dlBody .hx').first();
      const copy=dl.getByRole('button',{name:'Копировать карточку целиком как изображение'});
      await copy.focus();await p.keyboard.press('Escape');
      assert.ok(await copy.evaluate(b=>document.activeElement===b));
      const textAction=await dl.locator('[data-x=txt]').count();
      assert.equal(textAction,0,'Summary card must not offer a text export it cannot provide');
      const bonusXL=panel.locator('.dl-prot [data-x=xl]');
      await bonusXL.waitFor({state:'attached'});assert.equal(await panel.locator('.dl-prot [data-x=img]').count(),1);
      const first=await dl.evaluate(el=>cardToBlob(el).then(x=>[x.type,x.size]));
      assert.equal(first[0],'image/png');assert.ok(first[1]>3000);
      if(process.env.SHOTS&&preset==='style'&&((width===1440&&scheme==='light')||(width===320&&scheme==='dark'))){
        await p.addStyleTag({content:'html{scroll-behavior:auto!important}#m-dl .card{animation:none!important}body.isdemo::after,#mnav,#xtoast{display:none!important}#app>.top,#m-dl>.rp-top,#m-dl>.rdl-nav{position:static!important}'});
        await p.mouse.move(0,0);await p.evaluate(()=>document.activeElement?.blur());
        await dl.screenshot({path:path.join(process.env.SHOTS,width===1440?'Кнопки-ТМ-ПК.png':'Кнопки-ТМ-телефон.png'),animations:'disabled'});
      }
    }
   }
   console.log('PASS',width,scheme,preset);
  }
  assert.deepEqual(error,[]);
  await c.close();
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
