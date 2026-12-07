const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const vm=require('node:vm');
const {chromium}=require('playwright');
const root=process.argv[2]?path.resolve(process.argv[2]):path.resolve(__dirname,'..');
const shell=process.env.CHROMIUM;
(async()=>{
 const context=vm.createContext({});
 vm.runInContext(await fs.readFile(path.join(root,'theme-forecast.js'),'utf8'),context);
 const fixtureResult=vm.runInContext(`(() => {
  const x={dirs:[{key:'sim',label:'SIM',unit:'шт',plan:90,forecast:56,fcPct:56/90*100,need:9.12,pace:1.9,fact:12},{key:'phone',label:'Телефоны',unit:'₽',plan:100000,forecast:99999,fcPct:99.999,need:600,pace:11,fact:0},{key:'acc',label:'Аксессуары',unit:'₽',plan:100,forecast:84.999,fcPct:84.999,need:3,pace:5,fact:1},{key:'serv',label:'Услуги',unit:'₽',plan:0,forecast:90,fcPct:null,need:0,pace:2,fact:15},{key:'ins',label:'Страховки',unit:'₽',plan:90,forecast:0,fcPct:0,need:2,pace:0,fact:0},{key:'unavailable',label:'Нет данных',unit:'₽',plan:100,forecast:null,fcPct:null,need:null,pace:null,fact:null}], today:10,passed:9};
  const p={ok:100,warn:85,average:a=>a.reduce((x,v)=>x+v,0)/a.length};
  const fmt=(n)=>String(Math.round(n)),fmtU=(n,u)=>String(Math.round(n))+' '+u;
  const first=ThemeForecast.model(x,p),missing=ThemeForecast.model({...x,today:1,passed:0},p);
  return {keys:first.risks.map(q=>q.key).join(','),mean:first.mean,known:first.known.length,simGap:first.dirs[0].gap,noPlan:first.dirs[3].plan,zero:first.dirs[4].forecast,missingMean:missing.mean,missingFirst:missing.dirs[0].forecast,unavailable:first.dirs[5].forecast,
   html:ThemeForecast.render(first,{fmt,fmtU,salons:[]}),empty:ThemeForecast.render(missing,{fmt,fmtU,salons:[]})};
 })()`,context);
 assert.equal(fixtureResult.keys,'ins,sim,acc,phone');
 assert.equal(fixtureResult.known,4);
 assert.ok(Math.abs(fixtureResult.mean-(56/90*100+99.999+84.999)/4)<1e-10);
 assert.equal(fixtureResult.simGap,-34);
 assert.equal(fixtureResult.noPlan,null);
 assert.equal(fixtureResult.zero,0);
 assert.equal(fixtureResult.unavailable,null);
 assert.equal(fixtureResult.missingMean,null);
 assert.equal(fixtureResult.missingFirst,null);
 for(const str of ['меньше 100%','меньше 85%','34 шт','600 ₽','Нет плана','Нет прогноза'])assert.ok(fixtureResult.html.includes(str),str);
 assert.match(fixtureResult.empty,/Нет прогноза для сравнения/);
 assert.doesNotMatch(fixtureResult.empty,/Все направления с доступным прогнозом идут по плану/);
 console.log('PASS model: source data, ascending thresholds, units, gaps, unweighted mean, zero versus absent');
 const server=http.createServer(async(req,res)=>{
  try{const u=new URL(req.url,'http://127.0.0.1'), file=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
  if(!file.startsWith(root+'/'))throw Error('wrong path');
  res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(file)]||'application/octet-stream');
  res.end(await fs.readFile(file));}catch{res.statusCode=404;res.end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({...(shell?{executablePath:shell}:{}),args:['--no-sandbox']});
 try{
  for(const [role,width,height,scheme] of [['manager',1440,900,'light'],['tm',1440,900,'dark'],['manager',390,844,'dark'],['manager',320,780,'light']]){
   const ctx=await browser.newContext({viewport:{width,height},colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block'});
   await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
   await ctx.addInitScript(()=>localStorage.setItem('ny','0'));
   const p=await ctx.newPage();p.setDefaultTimeout(7500);const errors=[],requested=[];
   p.on('pageerror',err=>errors.push(err.message));p.on('request',req=>requested.push(req.url()));
   await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
   await p.locator('#btnIntranet').click();await p.locator('[data-demo="'+role+'"]').click();
   await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
   if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
   const pick=async n=>{
    await p.locator('#btnTheme').click();
    const layout=p.locator('#themeLayout');
    if(await layout.count()){
     const info=await layout.evaluate(el=>({input:el.tagName==='INPUT'&&el.type==='checkbox', checked:el.tagName==='INPUT'&&el.type==='checkbox'?el.checked:el.getAttribute('aria-pressed')==='true'||el.getAttribute('aria-checked')==='true'}));
     if(info.checked!==(n==='renewed'))await layout.click();
    }else await p.locator('#themePanel [data-pre="'+n+'"]').click();
    const colors=p.locator('#thSchemeSelect');
    if(n==='renewed'&&await colors.isVisible())await colors.selectOption(scheme);
    await p.locator('#thX').click();
   };
   const host=p.locator('#m-forecast');
   await pick('renewed');
   assert.equal(await p.locator('link[href^="theme-forecast.css"]').evaluate(el=>el.media),'all');
   if(width<900){await p.locator('#mnav [data-mt="__more"]').click();await p.locator('#msheet [data-mt="forecast"]').click();}
   else await p.locator('#tabseg [data-tab="forecast"]').click();
   await host.getByRole('heading',{name:'Прогноз',exact:true}).waitFor();
   assert.equal(await p.locator('#mgrHead').isVisible(),false);
   const meanB=await host.locator('[data-fc2-mean]').boundingBox();
   assert.ok(meanB.y>=0&&meanB.y+meanB.height<(width<900?height-60:height));
   const [[gain,mean,expectedTotal],actual,diagExact]=await Promise.all([
    p.evaluate(()=>{const a=aggregate(DATA),dirs=a.dirs.filter(x=>x.plan>0&&Number.isFinite(x.fcPct));return [dirs.filter(d=>d.fcPct<100).sort((a,b)=>a.fcPct-b.fcPct).map(d=>d.label),fmt(avg(dirs.map(d=>d.fcPct)))+'%',a.dirs.length];}),
    host.locator('.fc2-risk-name>b').allTextContents(),
    p.evaluate(()=>{const a=aggregate(DATA);return diagPane(DATA,a,true).map(x=>x[1]).join('').replace('<h2>Где отстаём</h2>','<h2>Где теряем деньги</h2>')===diagPane(DATA,a);})
   ]);
   assert.equal(diagExact,true);
   assert.deepEqual(actual,gain);
   assert.equal(await host.locator('[data-fc2-mean]').innerText(),mean);
   assert.equal(await host.locator('.fc2-dir').count(),expectedTotal);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.ok((await host.locator('.fc2-dir .fc2-values dd').allTextContents()).some(t=>t.includes('₽')));
   assert.ok((await host.locator('.fc2-dir .fc2-values dd').allTextContents()).some(t=>t.includes('шт')));
   assert.ok(await host.getByText('Источник прогноза: расчёт по темпу завершённых дней.').count()>0);
   if(process.env.FC_SHOTS&&width!==320)await p.screenshot({path:path.join(process.env.FC_SHOTS,`actual-forecast-${role}-${width}-${scheme}.png`)});
   if(gain.length){
    const first=host.locator('.fc2-risk-link').first();
    assert.match(await first.innerText(),/Не хватает/);
    assert.match(await first.innerText(),/Нужно в день/);
    const id=await first.getAttribute('href');
    await first.focus();await p.keyboard.press('Enter');
    assert.equal(await host.locator(id+' h3').evaluate(el=>document.activeElement===el),true);
   }
   await host.locator('[data-fc2-filter=risk]').click();
   assert.equal(await host.locator('.fc2-dir:not([hidden])').count(),gain.length);
   await host.locator('[data-fc2-filter=all]').click();
   assert.equal(await host.locator('.fc2-dir:not([hidden])').count(),expectedTotal);
   const jump=host.locator('.fc2-jump-select select');
   if(width<670){
    assert.equal(await jump.isVisible(),true);await jump.selectOption('fc2-reach');
   }else{
    assert.equal(await jump.isVisible(),false);const link=host.locator('nav [data-fc2-target="fc2-reach"]');await link.focus();await p.keyboard.press('Enter');
   }
   assert.equal(await host.locator('#fc2-reach h2').evaluate(el=>document.activeElement===el),true);
   const shop=host.locator('[data-fc2-salon]');
   assert.equal(await host.locator('.fc2-title [data-fc2-salon]').count(),0);
   assert.equal(await host.locator('.fc2-scroll-nav > :first-child [data-fc2-salon]').count(),1);
   if(width>=1400)assert.ok(await host.locator('.fc2-scroll-nav nav').evaluate(n=>n.scrollWidth<=n.clientWidth+1),'All desktop block buttons fit in the row');
   const other=(width<670?jump:host.locator('.fc2-scroll-nav nav a').first());
   const [fbox,otherBox]=await Promise.all([shop.boundingBox(),other.boundingBox()]);
   assert.ok(fbox&&otherBox&&fbox.x<otherBox.x&&Math.abs((fbox.y+fbox.height/2)-(otherBox.y+otherBox.height/2))<4,'salon first and in the same row');

   assert.ok((await shop.locator('option').allTextContents()).length>1);
   await shop.selectOption('0');
   assert.deepEqual(await p.evaluate(()=>aggregate(DATA).list.map(d=>d.name)),[await shop.locator('option[value="0"]').textContent()]);
   assert.equal(await shop.evaluate(el=>document.activeElement===el),true);
   const scopedRisk=await p.evaluate(()=>{
    const before=SEL;
    try{return DATA.salons.map((s,i)=>{
      SEL=String(i);const a=aggregate(DATA);
      return {i:String(i),risks:a.dirs.filter(x=>x.plan>0&&x.fcPct<100).sort((a,b)=>a.fcPct-b.fcPct).map(d=>({label:d.label,gap:fmtU(d.plan-d.forecast,d.unit),need:fmtU(d.need,d.unit)}))};
    }).sort((a,b)=>b.risks.length-a.risks.length)[0];}finally{SEL=before;}
   });
   assert.ok(scopedRisk.risks.length,'Expected an existing demo salon with a risk');
   await shop.selectOption(scopedRisk.i);
   assert.deepEqual(await host.locator('.fc2-risk-name>b').allTextContents(),scopedRisk.risks.map(x=>x.label));
   assert.deepEqual(await host.locator('.fc2-risk-nums').first().locator('b').allTextContents(),[scopedRisk.risks[0].gap,scopedRisk.risks[0].need]);
   await p.evaluate(()=>scrollTo(0,0));
   if(process.env.FC_SHOTS&&width!==320)await p.screenshot({path:path.join(process.env.FC_SHOTS,`actual-forecast-risk-${role}-${width}-${scheme}.png`)});
   const scopedLink=host.locator('.fc2-risk-link').first();
   await scopedLink.focus();await p.keyboard.press('Enter');
   assert.equal(await host.locator((await scopedLink.getAttribute('href'))+' h3').evaluate(el=>document.activeElement===el),true);
   await host.locator('[data-fc2-filter=risk]').click();
   assert.deepEqual(await host.locator('.fc2-dir:not([hidden]) h3').allTextContents(),scopedRisk.risks.map(x=>x.label));
   await shop.selectOption('all');
   await host.locator('.fc2-directions [data-x="xl"]').waitFor();
   const sheets=await p.evaluate(()=>cardSheets(document.querySelector('.fc2-directions')));
   assert.equal(sheets[0].rows.length,expectedTotal+1);
   assert.ok(sheets[0].rows.some(row=>row[1]==='шт'));
   assert.ok(sheets[0].rows.some(row=>row[1]==='₽'));
   const exported=await p.evaluate(()=>cardSheets(document.querySelector('.fc2-directions'))[0].rows.find(r=>r[1]==='шт')[3]);
   assert.equal(exported,await p.evaluate(()=>aggregate(DATA).dirs.find(d=>d.unit==='шт').forecast));
   await p.evaluate(()=>renderForecastReport(DATA,{...aggregate(DATA),today:1,passed:0}));
   assert.equal(await host.locator('[data-fc2-mean]').innerText(),'—');
   assert.equal(await host.locator('.fc2-risk-link').count(),0);
   assert.match(await host.locator('.fc2-risk').innerText(),/Нет прогноза для сравнения/);
   await p.evaluate(()=>renderForecastReport(DATA,aggregate(DATA)));
   await pick('classic');
   assert.equal(await p.locator('link[href^="theme-forecast.css"]').evaluate(el=>el.media),'not all');
   assert.equal(await host.locator('.fc2').count(),0);
   await host.locator('.fc-list').waitFor();
   assert.equal(await p.locator('#mgrHead').isVisible(),true);
   assert.deepEqual(errors,[]);
   assert.ok(requested.some(u=>u===origin+'/theme-forecast.js?v=forecast-salon1'));
   console.log(`PASS ${role} ${width} ${scheme}: actual menu, selection, ratios and units, keyboard jumps, export, diagnostic parity, classic`);
   await ctx.close();
  }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exitCode=1;});
