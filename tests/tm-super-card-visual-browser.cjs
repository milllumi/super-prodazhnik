const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),base=path.resolve(process.argv[2]||root);
const clean=s=>s.replace(/\s+/gu,' ').trim();
const shops=Array.from({length:12},(_,i)=>'Салон '+String(i+1).padStart(2,'0'));
const days=Array.from({length:31},(_,i)=>String(i+1).padStart(2,'0')+'.12.2026');
const values=days.map((_,i)=>i>=28?Array(12).fill(null):i===1?[0,...Array(11).fill(null)]:shops.map((_,j)=>i===8&&j===0?-12:100+i*5+10*j));
const forecast=shops.map(()=> '105%');
const grid=[
 ['', '4', 'Телефоны', ...shops.map(()=> '1500')],
 ['', '12', 'Прогноз', ...forecast],
 ['', 'План', 'Дата', ...shops, 'Итого', 'Закрытие'],
 ...days.map((d,i)=>['',String(i===1?0:1000),d,...values[i].map(v=>v==null?'':String(v)),'','']),
 ['', '2000', 'Итого',...values[0].map(String)]
];
const simGrid=[
 ['Дата',...days,'Итого'],
 ['Сим 1С', '5','0','','5'],
 ['План Сим 1С', '8','10','18','36'],
 ['Конверсия', '10%','2%','','6%'],
 ['Плановая конверсия', '10%','15%','12%','']
];
const salonResponse={by:'salons',salons:shops,cards:[
 {title:'Ежедневные продажи устройств с проверкой читаемости длинного названия',dir:'Телефоны',kind:'days',salons:shops,pct:false,days,plan:days.map((_,i)=>i===1?0:1200+i*10),v:values,tot:values[0],sums:[{label:'Прогноз',vals:shops.map(()=>105)}]},
 {title:'Конверсия по салонам',dir:'СИМ',kind:'days',salons:shops.slice(0,2),pct:true,days,plan:[],v:days.map((_,i)=>i===0?[4,5]:i===1?[0,2]:[null,null]),tot:[2,3],sums:[]}
]};
const empResponse={by:'emp',salons:shops,cards:[
 {title:'Продажи по сотрудникам',dir:'Телефоны',kind:'emp',rows:[{name:'Длинная фамилия сотрудника Тестов',days:4,n:12},{name:'Тест К.',days:0,n:0}],total:12}
]};
(async()=>{
 const serve=async base=>{const s=http.createServer(async(req,res)=>{try{
  const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(base,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(base+'/'))throw Error();
  res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
  await new Promise(r=>s.listen(0,'127.0.0.1',r));return s;};
 const ss=await Promise.all([serve(base),serve(root)]);
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 const matrix=['classic','pixel','style','comic'].flatMap(theme=>['light','dark'].map(scheme=>[theme,scheme]));
 const launch=async (srv,width)=>{
  const origin='http://127.0.0.1:'+srv.address().port, mobile=width<600;
  const c=await browser.newContext({viewport:{width,height:900},isMobile:mobile,hasTouch:mobile,serviceWorkers:'block',reducedMotion:'reduce'});await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>{for(const [k,v] of Object.entries({ny:'0',demoMode:'1',demoName:'ТМ Демо',demoRole:'manager',login:'тм демо',token:'demo'}))localStorage.setItem(k,v);});
  const p=await c.newPage(),errors=[];p.setDefaultTimeout(45000);p.on('pageerror',e=>errors.push(e.message));await p.goto(origin+'/',{waitUntil:'commit',timeout:45000});
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA?.canLinks&&GATE_DONE);await p.locator('#siteBoot .sl-screen').waitFor({state:'hidden'});
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.evaluate(([g,sim,s,e])=>{const original=api;api=(q,o)=>q.action==='cards_get'?Promise.resolve(q.by==='emp'?e:s):q.action==='tm_report'&&q.name==='details'?Promise.resolve({grid:g}):q.action==='tm_report'&&q.name==='sim'?Promise.resolve({grid:sim}):original(q,o);
   store.set(themeKey(),JSON.stringify({pre:'classic',scheme:'light',layout:true}));themeLoad();
  },[grid,simGrid,salonResponse,empResponse]);
  return {c,p,errors};
 };
 const go=(p,key)=>p.evaluate(key=>{if(key==='reports')RPT='details';setTab(key);},key);
 const card=(p,key)=>p.locator(key==='reports'?'#rpBody .sd-card':'#m-cards .cc-card').first();
 const read=loc=>loc.evaluate(el=>{
  const svg=el.querySelector('.cc-plot'), raw=JSON.parse(el.querySelector('[data-cards-chart]').dataset.cardsChart);
  return {title:el.querySelector('h2').textContent, raw,sheets:cardSheets(el),text:cardText(el),
   actions:[...el.querySelectorAll('button[data-x]')].map(e=>e.dataset.x).sort(),
   shops:[...el.querySelectorAll('.rp-sn')].map(e=>e.textContent),
   day:svg.getAttribute('data-cc-date'),
   fact:svg.getAttribute('data-cc-fact'), plan:svg.getAttribute('data-cc-plan')};
 });
 try{
 for(const width of (process.env.WIDTH?[Number(process.env.WIDTH)]:[1440,390,320])){
  const baseline=await launch(ss[0],width), snapshots={};
  for(const key of ['reports','cards']){
   await go(baseline.p,key);const a=card(baseline.p,key);
   await a.locator('.cc-bar').first().waitFor();await a.locator('button[data-x=xl]').waitFor({state:'attached'});
   snapshots[key]={initial:await read(a)};
   const v=a.locator('.cc-plot');await v.focus();await v.press('Home');await v.press('Enter');
   snapshots[key].pinned=await read(a);
  }
  await baseline.p.locator('#m-cards [data-cpg=emp]').click();
  snapshots.emp=clean(await baseline.p.locator('#m-cards .rp-emp table').first().innerText());
  assert.deepEqual(baseline.errors,[]);await baseline.c.close();
  const candidate=await launch(ss[1],width),after=candidate.p;
  await after.evaluate(()=>{
    window.tmCanvasTexts=[];
    const write=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(text,...rest){tmCanvasTexts.push(String(text));return write.call(this,text,...rest);};
    window.tmImages=[];Object.defineProperty(navigator,'clipboard',{value:{async write(items){
    const blob=await items[0].getType('image/png');const buf=await blob.arrayBuffer();const bitmap=await createImageBitmap(blob);
    window.tmImages.push({w:bitmap.width,h:bitmap.height,bytes:[...new Uint8Array(buf)]});bitmap.close();
  }},configurable:true});});

  for(const key of ['reports','cards']){
   await go(after,key);
   const b=card(after,key);
   await b.locator('.cc-bar').first().waitFor();await b.locator('button[data-x=xl]').waitFor({state:'attached'});
   assert.deepEqual(await read(b),snapshots[key].initial,key+' same source, values, controls, text and Excel');
   const all=await b.evaluate((el,matrix)=>matrix.map(([theme,scheme])=>{
     const h=document.documentElement;h.dataset.pre=theme;h.dataset.theme=scheme;if(theme==='classic')delete h.dataset.ios;else h.dataset.ios={pixel:'px',style:'bk',comic:'cm'}[theme];
     const q=s=>el.querySelector(s), r=s=>q(s)?.getBoundingClientRect();
     const g=r('.cc-chart'),plot=r('.cc-plot'), rail=r(':scope > .xt'), outlets=r('.cc-shops');
     const dates=[...el.querySelectorAll('.cc-x')].map(e=>e.getBoundingClientRect());
     return [theme,scheme,{chartH:plot.height,rail:rail.top,chartBottom:g.bottom,chartLeft:g.left,chartRight:g.right,outletLeft:outlets.left,outletTop:outlets.top,outletBottom:outlets.bottom,chartTop:g.top,plotW:plot.width,frameW:r('.cc-frame').width,axis:el.querySelectorAll('.cc-x').length,
      latest:el.querySelectorAll('.cc-latest').length,maxpage:document.documentElement.scrollWidth,win:innerWidth,
      overlap:dates.some((x,i)=>i>0&&x.left<dates[i-1].right-.25)}];
   }),[...matrix,['classic','light']]);
   for(const [theme,scheme,geom] of all.slice(0,-1)){
    assert.ok(geom.chartH>=156&&(width>730||geom.chartH<=372)&&geom.latest===1&&Math.abs(geom.plotW-geom.frameW)<=1&&geom.axis>1&&geom.rail>=Math.max(geom.chartBottom,geom.outletBottom)-1,JSON.stringify(geom));
    assert.ok(geom.maxpage<=geom.win+1&&!geom.overlap,JSON.stringify(geom));
    if(width>730){
      assert.ok(geom.outletLeft>=geom.chartRight,JSON.stringify(geom));
      assert.ok(geom.chartBottom>=geom.outletBottom-2,JSON.stringify(geom));
    }
    else assert.equal(geom.outletBottom,0,'prototype mobile has only the graph');
    console.log('PASS',width,key,theme,scheme,'adaptive 31-day plot, date spacing, action rail');
   }
   assert.equal(await b.locator('[data-tg]').count(),0,'no detailed-by-day disclosure');
   assert.equal(await b.evaluate(el=>!!el.querySelector('[data-card-export-data] [data-rp-lazy-grid]')),true);
   assert.equal(await b.locator('.xt .rb-more:visible').count(),0);
   for(const action of ['img','txt','xl'])assert.equal(await b.locator('.xt button[data-x='+action+']').isVisible(),true,action);
   const outlets=b.locator('[data-cc-outlets]');
   const table=outlets.locator('table.cc-outlet-table');
   assert.equal(await table.getAttribute('data-xl'),'skip');
   assert.deepEqual(await table.locator('thead th').allTextContents().then(x=>x.slice(0,2)),['ТТ','Месяц']);
   assert.equal(await table.locator('tbody tr').count(),snapshots[key].initial.shops.length);
   await b.locator('.xt .chart-copy-btn').first().waitFor({state:'visible'});
   assert.equal(await b.locator('.xt .chart-copy-btn').count(),1,'one graph action in the card toolbar');
   if(width>730){
    assert.ok(await b.evaluate(el=>el.querySelector('.cc-legend').getBoundingClientRect().bottom<=el.querySelector('.cc-frame').getBoundingClientRect().top+1));
    if(key==='reports')await outlets.getByRole('button',{name:'Скопировать только разбивку по салонам как PNG'}).waitFor({state:'visible'});
   }
   assert.equal(await b.locator('.cc-report-period').textContent(),'1–31 дек.');

   assert.equal(await outlets.isVisible(),width>730);
   const layout=await b.evaluate(el=>{
     const h=el.querySelector('.rp-dh').getBoundingClientRect(), k=el.querySelector('.cc-kpis').getBoundingClientRect(),
       s=el.querySelector('.cc-chart-strip').getBoundingClientRect(), frame=el.querySelector('.cc-frame').getBoundingClientRect(),
       outlets=el.querySelector('.cc-shops').getBoundingClientRect();
     return {head:h.bottom,kpi:[k.top,k.bottom,k.height],strip:[s.top,s.bottom],plot:frame.top,outlets:outlets.top};
   });
   assert.ok(layout.head<=layout.strip[0]&&layout.strip[1]<=layout.plot+1);
   if(width>730)assert.ok(layout.kpi[2]>0&&Math.abs(layout.kpi[0]-layout.outlets)<=2&&layout.kpi[1]<=layout.strip[0]);
   else assert.equal(layout.kpi[2],0);
   if(process.env.SHOTS)await b.screenshot({animations:'disabled',style:'.top,#mnav,.demo-banner,body.isdemo::after{visibility:hidden!important}',timeout:45000,path:path.join(process.env.SHOTS,`${key}-${width}.png`)});
   const v=b.locator('.cc-plot');await v.focus();await v.press('Home');await v.press('Enter');
   assert.deepEqual(await read(b),snapshots[key].pinned,key+' same pinned reading and exports');
   assert.equal(await table.locator('[data-cc-shop-date]').getAttribute('data-cc-day'),snapshots[key].pinned.day,'same pinned date in table heading');
   assert.ok((await table.locator('[data-cc-shop-day]').allTextContents()).some(v=>v.trim()!=='—'),'day values in right panel');

   const rail=b.locator('.xt');
   const start=await after.evaluate(()=>{tmCanvasTexts.length=0;return tmImages.length;});
   await rail.locator('.chart-copy-btn').click();await after.waitForFunction(count=>tmImages.length===count+1,start);
   await rail.locator('[data-x=img]').click();await after.waitForFunction(count=>tmImages.length===count+2,start);
   const exports=await after.evaluate(start=>tmImages.slice(start),start);
   assert.ok(!(await after.evaluate(()=>tmCanvasTexts.join(' '))).match(/Просмотрите дни|нажмите.*закрепить|День закреплён/iu),'Non-visible help and live announcements must not enter either PNG');

   assert.ok(exports.every(x=>x.w>=300&&x.h>=300&&x.bytes[0]===137&&x.bytes.length>2000),'Both real PNGs must decode');
   if(width===1440)assert.ok(exports[1].w>exports[0].w,'Whole card retains the separate right table');
   if(process.env.SHOTS)for(const [i,png] of exports.entries())await fs.writeFile(path.join(process.env.SHOTS,`${key}-${width}-${i?'card':'graph'}.png`),Buffer.from(png.bytes));
   console.log('PASS PNG',key,width,exports.map(x=>[x.w,x.h]));
   if(width===1440){
    const size=()=>v.evaluate(el=>[el.clientWidth,el.clientHeight]);
    const old=await size();await after.setViewportSize({width:390,height:900});
    await after.waitForFunction(([key,expected])=>{const el=document.querySelector(key==='reports'?'#rpBody .sd-card .cc-plot':'#m-cards .cc-card .cc-plot');return el.clientWidth<expected&&Math.abs(el.clientWidth-el.viewBox.baseVal.width)<=1;},[key,old[0]]);
    const mid=await size();assert.ok(mid[0]<old[0]&&mid[1]<old[1],JSON.stringify({old,mid}));
    assert.equal(await v.getAttribute('data-cc-date'),'01.12','pinned date survives orientation/width change');
    await after.setViewportSize({width:1440,height:900});
    await after.waitForFunction(([key,expected])=>{const el=document.querySelector(key==='reports'?'#rpBody .sd-card .cc-plot':'#m-cards .cc-card .cc-plot');return el.clientWidth===expected&&el.viewBox.baseVal.width===expected;},[key,old[0]]);
    assert.equal(await v.getAttribute('data-cc-date'),'01.12');
    console.log('PASS',key,'grow and shrink, same pinned date and value');
   }

  }
  await after.locator('#m-cards [data-cpg=emp]').click();
  assert.equal(clean(await after.locator('#m-cards .rp-emp table').first().innerText()),snapshots.emp);
  assert.deepEqual(candidate.errors,[]);await candidate.c.close();
 }
 }finally{await browser.close();await Promise.all(ss.map(s=>new Promise(r=>s.close(r))));}
})().catch(err=>{console.error(err);process.exit(1);});
