const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const clean=s=>s.replace(/\s+/gu,' ').trim();
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+'/'))throw Error();
 res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {}),args:['--no-sandbox']});
 try{
 for(const [width,scheme,preset] of [[320,'dark','classic'],[390,'light','pixel'],[1024,'dark','style'],[1440,'light','comic']]){
  const c=await b.newContext({viewport:{width,height:900},colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block'});await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="manager"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.locator('#btnTheme').click();await p.locator('#themePanel [data-pre="'+preset+'"]').click();await p.locator('#thX').click();
  await p.evaluate(()=>{
   const x={key:'phones',label:'Телефоны',unit:'₽',fact:25,plan:300,planDay:11,days:[{d:'01.12.2026',v:25},{d:'02.12.2026',v:0},{d:'03.12.2026',v:null}]};
   const d={...DATA,daysPassed:1,daysInMonth:30,salons:[{name:'Тест',dirs:[x]}],today:4};
   paint(d);setTab('days');
  });
  const textual=async (host,rx)=>assert.match(clean(await host.innerText()),rx);
  await textual(p.locator('#m-days [data-chart-last]'),/02\.12.*План 100%.*Факт 0%/);
  await p.locator('#m-days [data-dir=phones]').click();
  await textual(p.locator('#m-days [data-chart-last]'),/02\.12.*План 11 ₽.*Факт 0 ₽/);
  assert.equal(await p.locator('#m-days .bar').count(),2);
  assert.equal(await p.locator('#m-days .avgline').count(),1);
  // Mount real renderer output so SVG path geometry and actual theme layout are exercised.
  await p.evaluate(()=>{
   const labels=['01.12','02.12','03.12','04.12'];
   const plan=[31,0,null,300], vals=[15,0,null,null];
   const box=document.createElement('div');box.id='chart-fixtures';box.className='stack';
   const wrap=(key,markup)=>'<article class="card" data-ch="'+key+'">'+markup+'</article>';
   box.innerHTML=wrap('bar',rpBars(vals,labels,{line:plan,f:v=>fmt(v)+' ₽'}))+
    wrap('line',rpLine(vals,labels,{line:[31,null,100,300],f:v=>fmt(v,1)+'%'}))+
    wrap('recon',reconBody({days:labels},{key:'all',label:'Тест',series:{traffic:[100,200,null,null],sim1c:[2,0,null,null],plan:[3,0,null,30],planConv:5}}))+
    wrap('pace',anPace(DATA))+
    wrap('noplan',rpBars(vals,labels,{f:v=>fmt(v)}))+
    wrap('nodata',rpBars([null],['01.12'],{line:[99],f:v=>fmt(v)}));
   document.querySelector('#workMain').append(box);
  });
  const fix=key=>p.locator('[data-ch='+key+']');
  await textual(fix('bar').locator('[data-chart-last]'),/02\.12.*План 0 ₽.*Факт 0 ₽/);
  await textual(fix('line').locator('[data-chart-last]'),/02\.12.*План —.*Факт 0%/);
  await textual(fix('recon').locator('[data-chart-last]'),/02\.12.*Сим 1С.*План 0 шт.*Факт 0 шт.*Трафик.*План 0 чел\..*Факт 200 чел\..*Конверсия.*План 5%.*Факт 0%/);
  await textual(fix('pace').locator('[data-chart-last]'),/2-е число.*План 10 ₽.*Факт 0 ₽/);
  assert.equal(await fix('noplan').locator('[data-chart-last]').count(),0);
  await textual(fix('nodata').locator('[data-chart-last]'),/Нет факта по дням/);
  for(const key of ['bar','line','recon','pace']){
   assert.match(await fix(key).locator('path.chart-plan-curve').first().getAttribute('d'),/^M.* C/);
   assert.equal(await fix(key).locator('polyline.rp-pl').count(),0);
  }
  assert.equal(await fix('bar').locator('circle.chart-plan-dot').count(),1);
  // Cards now use their approved interactive chart instead of the retired summary.
  // Exercise the actual report path (including binding and selected-day state).
  await p.evaluate(()=>{
   const previous=api, labels=['01.12','02.12','03.12','04.12'], plan=[31,0,null,300], vals=[15,0,null,null];
   const fixture={salons:['А'],by:'salons',cards:[{kind:'days',title:'Данные за день',dir:'СИМ',salons:['А'],pct:false,days:labels,v:vals.map(v=>[v]),plan,tot:[15],sums:[]}]};
   api=(q,o)=>q.action==='cards_get'?Promise.resolve(fixture):previous(q,o);
   document.querySelector('#chart-fixtures').remove();
   setTab('cards');
  });
  const card=p.locator('#m-cards .cc-card').filter({has:p.getByRole('heading',{name:'Данные за день',exact:true})});
  const plot=card.locator('.cc-plot');
  await plot.locator('.cc-grid').first().waitFor({state:'attached'});
  assert.equal(await card.locator('[data-chart-last],.cc-readout,[data-cc-select]').count(),0,'retired summary stays removed');
  assert.equal(await plot.getAttribute('data-cc-date'),'02.12');
  assert.match(await plot.getAttribute('data-cc-plan'),/^0\s+шт$/);
  assert.match(await plot.getAttribute('data-cc-fact'),/^0\s+шт$/);
  assert.equal(await plot.locator('.cc-bar').count(),2,'zero is drawn; missing observations are not');
  assert.match(await plot.locator('path.chart-plan-curve').getAttribute('d'),/^M.* C/);
  assert.equal(await card.locator('polyline.rp-pl').count(),0);
  assert.equal(await plot.locator('circle.cc-plan-dot').count(),1,'isolated plan after a gap is preserved');
  await plot.focus();
  await p.keyboard.press('Home');
  await p.keyboard.press('ArrowRight');
  await textual(card.locator('[data-cc-tooltip]'),/02\.12.*Факт: 0 шт.*План: 0 шт/);
  await p.keyboard.press('Enter');
  assert.equal(await plot.getAttribute('data-cc-date'),'02.12');
  assert.equal(await card.getAttribute('data-cc-pinned'),null); // pin belongs to the chart, not the card
  assert.equal(await card.locator('[data-cards-chart]').getAttribute('data-cc-pinned'),'');
  await p.keyboard.press('Escape');
  assert.equal(await card.locator('[data-cc-tooltip]').isVisible(),false);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(error,[]);
  console.log('PASS',width,scheme,preset,'last observed date, actual daily plan/fact, and smooth SVG curves');
  await c.close();
 }
 }finally{await b.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});
